import { PartialType } from '@nestjs/mapped-types';
import { CreateMetaDto } from './create-meta.dto.js';

// An explicit null is validated (400) instead of reaching a NOT NULL column.
// clientId keeps accepting null through its own @IsOptional.
export class UpdateMetaDto extends PartialType(CreateMetaDto, {
  skipNullProperties: false,
}) {}
