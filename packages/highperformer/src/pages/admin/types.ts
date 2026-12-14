import type { components } from '@cbioportal-cell-explorer/api-client'

type Schemas = components['schemas']

export type AdminDataset = Schemas['DatasetAdminResponse']
export type AdminCollection = Schemas['CollectionAdminResponse']
export type AdminDatasource = Schemas['DatasourceResponse']
export type StrataSummary = Schemas['StrataSummary']
export type ObsColumn = Schemas['ObsColumnInfo']
export type AdminFilter = Schemas['FilterAdminResponse']
export type AdminField = Schemas['FieldAdminResponse']
/**
 * What the mapping grid, picker and Columns tab read about a filter field.
 * Derived from the enabled filter fields; those pages move to bindings in the next task.
 */
export type FacetDefinition = Pick<AdminField, 'key' | 'label' | 'canonical' | 'suggested'> & { order: number }
