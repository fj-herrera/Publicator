import { Autocomplete, TextField } from '@mui/material'
import './publications.css'

type FilterOption = { id: string; label: string }

type PublicationMultiFilterProps = {
  label: string
  options: FilterOption[]
  value: string[]
  onChange: (value: string[]) => void
}

function PublicationMultiFilter({
  label,
  options,
  value,
  onChange,
}: PublicationMultiFilterProps) {
  return (
    <Autocomplete
      className="publication-filter"
      disableCloseOnSelect
      getOptionLabel={(option) => option.label}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      multiple
      onChange={(_event, selected) => onChange(selected.map((option) => option.id))}
      options={options}
      renderInput={(params) => (
        <TextField {...params} label={label} placeholder={value.length === 0 ? 'Select' : ''} />
      )}
      renderOption={(props, option) => <li {...props} key={option.id}>{option.label}</li>}
      size="small"
      value={options.filter((option) => value.includes(option.id))}
    />
  )
}

export default PublicationMultiFilter
