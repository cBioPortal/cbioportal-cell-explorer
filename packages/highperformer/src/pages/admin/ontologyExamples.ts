/** Example searches under each lookup box; each returns a term its field accepts. */
export const LOOKUP_EXAMPLES: Record<string, string[]> = {
  CL: ['T cell', 'B cell', 'alveolar macrophage'],
  UBERON: ['lung', 'blood', 'bone marrow'],
  MONDO: ['melanoma', 'lung adenocarcinoma', 'breast carcinoma'],
  EFO: ["10x 3' v3", 'Smart-seq2', 'CITE-seq'],
  PATO: ['normal', 'female', 'male'],
  HsapDv: ['adult', '50-year-old', 'newborn'],
  MmusDv: ['Theiler stage 22', 'prime adult', 'embryonic'],
  OncoTree: ['LUAD', 'melanoma', 'breast'],
}

/** Brief example labels for each Sources row, keyed by name or name/organism. */
const ROW_EXAMPLES: Record<string, string[]> = {
  CL: ['T cell', 'alveolar macrophage'],
  UBERON: ['lung', 'bone marrow'],
  MONDO: ['melanoma', 'lung adenocarcinoma'],
  EFO: ["10x 3' v3", 'Smart-seq2'],
  PATO: ['female', 'male', 'normal'],
  HsapDv: ['adult stage', '50-year-old stage'],
  MmusDv: ['Theiler stage 22', 'prime adult stage'],
  OncoTree: ['Lung Adenocarcinoma (LUAD)', 'Melanoma (MEL)'],
  'GENCODE/human': ['TP53', 'CD8A'],
  'GENCODE/mouse': ['Trp53', 'Cd8a'],
  NCBITaxon: ['Homo sapiens', 'Mus musculus'],
}

export const rowExamples = (name: string, organism?: string | null): string[] =>
  ROW_EXAMPLES[organism ? `${name}/${organism}` : name] ?? []
