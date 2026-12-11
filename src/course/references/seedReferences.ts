import type { ScientificReference } from '../../types/course'

/**
 * Main bibliography indicated by the professor. Only details given in the course brief are filled in;
 * chapter numbers, pages and chapter authors must be confirmed against the professor's copy, so `verified` is false
 * and the pending fields are left empty (no invented pages, DOIs or authors).
 */
export const SEED_REFERENCES: ScientificReference[] = [
  {
    id: 'ref_chung_otps_2019',
    lessonIds: [],
    title: 'Operative Techniques in Plastic Surgery. Volume I, Part 1: Facial Aesthetic, Section X (chapters 41 to 49, pending confirmation)',
    authors: 'Kevin C. Chung (Editor-in-Chief)',
    chapter: '41 a 49 (a confirmar no exemplar)',
    edition: '1st',
    year: '2019',
    pages: '',
    source: 'Wolters Kluwer',
    doi: '',
    pmid: '',
    url: '',
    notes: 'Referência principal do curso. Associar capítulos específicos a cada aula após conferência no exemplar fornecido. Não reproduzir texto ou figuras protegidas.',
    kind: 'published',
    evidence: 'not_rated',
    verified: false,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
]
