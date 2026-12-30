import {
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { SkillGroup } from '../../skill-group/entities/skill-group.entity.js';
import { Skill } from '../../skill/entities/skill.entity.js';

@Entity()
@Unique('UQ_skill_group_skill_pair', ['skillGroup', 'skill'])
export class SkillGroupSkill {
  @PrimaryGeneratedColumn('identity', {
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'PK_skill_group_skill_id',
  })
  id: number;

  @ManyToOne(() => SkillGroup, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'skill_group_id',
    foreignKeyConstraintName: 'FK_skill_group_skill_group',
  })
  skillGroup: SkillGroup;

  @ManyToOne(() => Skill, { nullable: false })
  @JoinColumn({
    name: 'skill_id',
    foreignKeyConstraintName: 'FK_skill_group_skill_skill',
  })
  skill: Skill;
}