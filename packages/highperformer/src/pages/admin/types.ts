import type { components } from '@cbioportal-cell-explorer/api-client'

type Schemas = components['schemas']

export type AdminDataset = Schemas['DatasetAdminResponse']
export type AdminCollection = Schemas['CollectionAdminResponse']
export type AdminDatasource = Schemas['DatasourceResponse']
export type StrataSummary = Schemas['StrataSummary']
export type ObsColumn = Schemas['ObsColumnInfo']
export type AdminFilter = Schemas['FilterAdminResponse']
export type AdminField = Schemas['FieldAdminResponse']
export type FieldBinding = Schemas['FieldBindingResponse']
export type BindingUpdate = Schemas['BindingUpdate']
export type UnboundColumn = Schemas['UnboundColumn']

export type ValueMap = Schemas['ValueMapResponse']
export type FieldMap = Schemas['FieldMap']
export type ValueRow = Schemas['ValueRow']
export type MapEntry = Schemas['Entry']
export type MapBatch = Schemas['HistoryBatch']
export type MapHistoryRow = Schemas['HistoryRow']
export type ValueChange = Schemas['ValueChange']
export type BatchResult = Schemas['BatchResponse']
export type TermHit = Schemas['TermResult']
