import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Publication } from '../../publication/entities/publication.entity.js';
import { Asset } from '../../asset/entities/asset.entity.js';

@Entity()
@Unique('UQ_publication_asset_publication_asset_role', [
  'publication',
  'asset',
  'role',
])
export class PublicationAsset {
  @PrimaryGeneratedColumn('identity', {
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'PK_publication_asset',
  })
  id: number;

  @Column({
    type: 'varchar',
    nullable: false,
  })
  role: string;

  @ManyToOne(() => Publication, {
    nullable: false,
  })
  @JoinColumn({
    name: 'publication_id',
    foreignKeyConstraintName: 'FK_publication_asset_publication',
  })
  publication: Publication;

  @ManyToOne(() => Asset, {
    nullable: false,
  })
  @JoinColumn({
    name: 'asset_id',
    foreignKeyConstraintName: 'FK_publication_asset_asset',
  })
  asset: Asset;
}