import 'reflect-metadata'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { DataSource } from 'typeorm'
import { Client } from '../client/entities/client.entity.js'
import { Meta } from './entities/meta.entity.js'
import { MetaController } from './meta.controller.js'
import { MetaService } from './meta.service.js'

// Same PostgreSQL strategy as media-storage.integration.spec.ts, on its own port range.
const port = 55000 + (process.pid % 900)
const schemaPath = join(dirname(fileURLToPath(import.meta.url)), '../../../../schema.sql')
const requirePostgres = process.env.REQUIRE_PG_TESTS === '1'
let embedded: { stop: () => Promise<void> } | undefined
let dataDirectory = ''

describe('metadata API against PostgreSQL', () => {
  let ds: DataSource | undefined
  let app: INestApplication | undefined
  let unavailableReason: string | undefined
  let sequence = 0

  const http = () => request(app!.getHttpServer())
  const patch = (id: number, body: object) => http().patch(`/metadata/${id}`).send(body)
  const newMeta = () => ({ title: 'Title', slug: `slug-${++sequence}`, date: '2026-01-01', status: 'draft' })
  const createMeta = async () => (await http().post('/metadata').send(newMeta()).expect(201)).body as Meta
  const readMeta = async (id: number) => (await http().get(`/metadata/${id}`).expect(200)).body as Meta

  beforeAll(async () => {
    try {
      if (process.env.PG_TESTS_SIMULATE_UNAVAILABLE === '1') {
        throw new Error('simulated: embedded PostgreSQL unavailable')
      }

      const { default: EmbeddedPostgres } = await import('embedded-postgres')
      dataDirectory = await mkdtemp(join(tmpdir(), 'publicator-it-pg-'))
      const server = new EmbeddedPostgres({
        databaseDir: join(dataDirectory, 'data'),
        user: 'it',
        password: 'it',
        port,
        persistent: false,
        onLog: () => undefined,
        onError: () => undefined,
      })
      await server.initialise()
      await server.start()
      embedded = server
      await server.createDatabase('it')
    } catch (error) {
      unavailableReason = error instanceof Error ? error.message : String(error)

      if (requirePostgres) {
        throw new Error(
          `REQUIRE_PG_TESTS=1 but embedded PostgreSQL is unavailable: ${unavailableReason}`,
          { cause: error },
        )
      }

      console.warn(`PostgreSQL integration tests skipped: ${unavailableReason}`)
      return
    }

    ds = new DataSource({
      type: 'postgres',
      host: '127.0.0.1',
      port,
      username: 'it',
      password: 'it',
      database: 'it',
      entities: [Meta, Client],
    })
    await ds.initialize()
    await ds.query(await readFile(schemaPath, 'utf8'))
    const module = await Test.createTestingModule({
      controllers: [MetaController],
      providers: [
        MetaService,
        { provide: getRepositoryToken(Meta), useValue: ds.getRepository(Meta) },
        { provide: getRepositoryToken(Client), useValue: ds.getRepository(Client) },
      ],
    }).compile()
    app = module.createNestApplication()
    // Mirrors the global pipe in main.ts.
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
    await app.init()
  }, 120_000)

  afterAll(async () => {
    await app?.close()
    if (ds?.isInitialized) await ds.destroy()
    await embedded?.stop()
    if (dataDirectory) await rm(dataDirectory, { recursive: true, force: true })
  })

  beforeEach((context) => {
    if (!app) context.skip(true, unavailableReason)
  })

  it.each(['draft', 'published'])('accepts the status %s on create and update', async (status) => {
    const created = await http().post('/metadata').send({ ...newMeta(), status }).expect(201)
    const updated = await patch(created.body.id, { status }).expect(200)

    expect(updated.body.status).toBe(status)
  })

  it.each(['unpublished', 'Published', ' draft', 'other', '', null, 5])(
    'rejects the status %j on create and update',
    async (status) => {
      await http().post('/metadata').send({ ...newMeta(), status }).expect(400)
      const meta = await createMeta()
      await patch(meta.id, { status }).expect(400)

      expect((await readMeta(meta.id)).status).toBe('draft')
    },
  )

  it.each(['title', 'slug', 'date'])('rejects a null %s on update', async (field) => {
    const meta = await createMeta()

    await patch(meta.id, { [field]: null }).expect(400)
  })

  it('rejects an empty update', async () => {
    const meta = await createMeta()

    await patch(meta.id, {}).expect(400)
  })

  it('assigns, keeps and removes the client', async () => {
    const client = await ds!.getRepository(Client).save({ name: 'client' })
    const meta = await createMeta()

    const assigned = await patch(meta.id, { clientId: client.id }).expect(200)
    expect(assigned.body.client).toMatchObject({ id: client.id })

    const untouched = await patch(meta.id, { title: 'Renamed' }).expect(200)
    expect(untouched.body).toMatchObject({ title: 'Renamed', slug: meta.slug, client: { id: client.id } })

    const removed = await patch(meta.id, { clientId: null }).expect(200)
    expect(removed.body.client).toBeNull()
  })

  it('returns 404 for a missing client without changing anything', async () => {
    const meta = await createMeta()

    const response = await patch(meta.id, { title: 'Renamed', clientId: 999999 }).expect(404)

    expect(response.body.message).toBe('Client with id 999999 not found')
    expect((await readMeta(meta.id)).title).toBe('Title')
  })

  it('returns 409 for a duplicate slug', async () => {
    const first = await createMeta()
    const second = await createMeta()

    await patch(second.id, { slug: first.slug }).expect(409)
  })

  it.each([{ title: 'Renamed' }, { clientId: null }, { clientId: 888888 }])(
    'returns 404 naming the metadata for a missing id with %j',
    async (body) => {
      const response = await patch(999999, body).expect(404)

      expect(response.body.message).toBe('Meta with id 999999 not found')
    },
  )

  it('does not let a slower update overwrite a field changed meanwhile', async () => {
    const client = await ds!.getRepository(Client).save({ name: 'slow client' })
    const meta = await createMeta()
    // Locking client holds the first request between reading and writing the metadata.
    const blocker = ds!.createQueryRunner()
    await blocker.startTransaction()
    let slow: PromiseLike<{ status: number }>
    let fast: PromiseLike<{ status: number }>
    try {
      await blocker.query('LOCK TABLE client IN ACCESS EXCLUSIVE MODE')
      slow = patch(meta.id, { title: 'New title', clientId: client.id }).then((response) => response)
      await vi.waitFor(async () => {
        const [{ count }] = await ds!.query('SELECT count(*)::int AS count FROM pg_locks WHERE NOT granted')
        expect(count).toBeGreaterThan(0)
      }, { timeout: 4000 })
      fast = patch(meta.id, { status: 'published' }).then((response) => response)
      // Its response reads the client too, so wait for the write and not for the response.
      await vi.waitFor(async () => {
        const [row] = await ds!.query('SELECT status FROM meta WHERE id = $1', [meta.id])
        expect(row.status).toBe('published')
      }, { timeout: 4000 })
      await blocker.commitTransaction()
    } finally {
      if (blocker.isTransactionActive) await blocker.rollbackTransaction()
      await blocker.release()
    }

    expect((await slow).status).toBe(200)
    expect((await fast).status).toBe(200)
    expect(await readMeta(meta.id)).toMatchObject({ title: 'New title', status: 'published' })
  })
})
