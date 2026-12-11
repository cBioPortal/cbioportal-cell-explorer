import type { components } from '@cbioportal-cell-explorer/api-client'

type Schemas = components['schemas']

export type AdminDataset = Schemas['DatasetAdminResponse']
export type AdminCollection = Schemas['CollectionAdminResponse']
export type AdminDatasource = Schemas['DatasourceResponse']
export type FacetDefinition = Schemas['FacetDefinitionResponse']
export type StrataSummary = Schemas['StrataSummary']
export type ObsColumn = Schemas['ObsColumnInfo']
export type AdminFilter = Schemas['FilterAdminResponse']
