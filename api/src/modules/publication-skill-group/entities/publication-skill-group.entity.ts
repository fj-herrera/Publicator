import {
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Publication } from '../../publication/entities/publication.entity.js';
import { SkillGroup } from '../../skill-group/entities/skill-group.entity.js';

@Entity()
@Unique('UQ_publication_skill_group_pair', ['publication', 'skillGroup'])
export class PublicationSkillGroup {
  @PrimaryGeneratedColumn('identity', {
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'PK_publication_skill_group_id',
  })
  id: number;

  @ManyToOne(() => Publication, { nullable: false })
  @JoinColumn({
    name: 'publication_id',
    foreignKeyConstraintName: 'FK_publication_skill_group_publication',
  })
  publication: Publication;

  @ManyToOne(() => SkillGroup, { nullable: false })
  @JoinColumn({
    name: 'skill_group_id',
    foreignKeyConstraintName: 'FK_publication_skill_group_skill_group',
  })
  skillGroup: SkillGroup;
}