// Bail de location meublée (contrat type du décret n° 2015-587, annexe 2), lié à un état des lieux d'entrée.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { db, uid, type Bail, type Signature } from '../db'
import { modeleDe } from '../templates'
import { sha256Hex } from './hash'
import { construireDocument } from './model'
import { lirePdf } from './store'

export type Valeur = string | number | boolean | string[] | undefined
export type Champs = Record<string, Valeur>

export interface Champ {
  k: string
  label: string
  type?: 'text' | 'number' | 'date' | 'textarea' | 'choix' | 'oui-non' | 'cases' | 'email'
  options?: string[]
  obligatoire?: boolean
  aide?: string
  suffixe?: string
  si?: (c: Champs) => boolean
}
export interface Section { id: string; titre: string; champs: Champ[]; texte?: string; siTexte?: (c: Champs) => boolean }

/** Annexe obligatoire : l'état des lieux d'entrée (rattaché dès qu'il est signé). */
export const ANNEXE_EDL = 'État des lieux d’entrée, inventaire et état détaillé du mobilier'

const oui = (k: string) => (c: Champs) => c[k] === true
const egal = (k: string, v: string) => (c: Champs) => c[k] === v

export const SECTIONS: Section[] = [
  {
    id: 'parties', titre: 'I. Désignation des parties', champs: [
      { k: 'bailleur.nom', label: 'Nom et prénom, ou dénomination du bailleur', obligatoire: true },
      { k: 'bailleur.adresse', label: 'Domicile ou siège social du bailleur', obligatoire: true },
      { k: 'bailleur.qualite', label: 'Qualité du bailleur', type: 'choix', options: ['Personne physique', 'Personne morale'], obligatoire: true },
      { k: 'bailleur.sciFamiliale', label: 'Société civile constituée exclusivement entre parents et alliés jusqu’au quatrième degré', type: 'oui-non', si: egal('bailleur.qualite', 'Personne morale') },
      { k: 'bailleur.email', label: 'Adresse e-mail du bailleur', type: 'email' },
      { k: 'mandataire.nom', label: 'Nom ou raison sociale du mandataire' },
      { k: 'mandataire.adresse', label: 'Adresse du mandataire', si: (c) => !!c['mandataire.nom'] },
      { k: 'mandataire.activite', label: 'Activité exercée par le mandataire', si: (c) => !!c['mandataire.nom'] },
      { k: 'mandataire.carte', label: 'Numéro et lieu de délivrance de la carte professionnelle', si: (c) => !!c['mandataire.nom'] },
      { k: 'garant', label: 'Nom et adresse du garant', type: 'textarea' },
      { k: 'locataire.nom', label: 'Nom et prénom du locataire', obligatoire: true },
      { k: 'locataire.email', label: 'Adresse e-mail du locataire', type: 'email' },
      { k: 'locataire2.nom', label: 'Nom et prénom du second locataire' },
      { k: 'locataire2.email', label: 'Adresse e-mail du second locataire', type: 'email', si: (c) => !!c['locataire2.nom'] },
    ],
  },
  {
    id: 'objet', titre: 'II. Objet du contrat', champs: [
      { k: 'logement.adresse', label: 'Adresse du logement', obligatoire: true },
      { k: 'logement.batiment', label: 'Bâtiment / escalier / étage / porte' },
      { k: 'logement.identifiantFiscal', label: 'Identifiant fiscal du logement', aide: 'Sur impots.gouv.fr, espace particulier › Biens immobiliers.' },
      { k: 'logement.typeImmeuble', label: 'Type d’immeuble', type: 'choix', options: ['Immeuble collectif', 'Immeuble individuel'], obligatoire: true },
      { k: 'logement.regime', label: 'Régime juridique', type: 'choix', options: ['Mono-propriété', 'Copropriété'], obligatoire: true },
      { k: 'logement.periode', label: 'Période de construction', type: 'choix', options: ['Avant 1949', 'De 1949 à 1974', 'De 1975 à 1989', 'De 1989 à 2005', 'Depuis 2005'], obligatoire: true },
      { k: 'logement.surface', label: 'Surface habitable', type: 'number', suffixe: 'm²', obligatoire: true },
      { k: 'logement.pieces', label: 'Nombre de pièces principales', type: 'number', obligatoire: true },
      { k: 'logement.autresParties', label: 'Autres parties du logement', type: 'cases', options: ['Grenier', 'Comble aménagé ou non', 'Terrasse', 'Balcon', 'Loggia', 'Jardin'] },
      { k: 'logement.autresPartiesAutre', label: 'Autres parties (autre)' },
      { k: 'logement.equipements', label: 'Éléments d’équipement du logement', type: 'textarea', aide: 'Construit pièce par pièce à partir de l’inventaire de référence du logement.' },
      { k: 'logement.chauffage', label: 'Production de chauffage', type: 'choix', options: ['Individuel', 'Collectif'], obligatoire: true },
      { k: 'logement.chauffageRepartition', label: 'Modalités de répartition de la consommation de chauffage', si: egal('logement.chauffage', 'Collectif') },
      { k: 'logement.eauChaude', label: 'Production d’eau chaude sanitaire', type: 'choix', options: ['Individuel', 'Collectif'], obligatoire: true },
      { k: 'logement.eauChaudeRepartition', label: 'Modalités de répartition de la consommation d’eau chaude', si: egal('logement.eauChaude', 'Collectif') },
      { k: 'logement.dpe', label: 'Classe du diagnostic de performance énergétique (DPE)', type: 'choix', options: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], obligatoire: true },
      { k: 'logement.energieMin', label: 'Dépenses annuelles d’énergie estimées pour un usage standard : minimum', type: 'number', suffixe: '€', obligatoire: true },
      { k: 'logement.energieMax', label: 'Dépenses annuelles d’énergie estimées : maximum', type: 'number', suffixe: '€', obligatoire: true },
      { k: 'logement.energieAnnee', label: 'Année de référence des prix de l’énergie', type: 'number', obligatoire: true },
      { k: 'destination', label: 'Destination des locaux', type: 'choix', options: ['Usage d’habitation', 'Usage mixte professionnel et d’habitation'], obligatoire: true },
      { k: 'accessoires', label: 'Locaux et équipements accessoires à usage privatif', type: 'cases', options: ['Cave', 'Parking', 'Garage'] },
      { k: 'accessoiresDetail', label: 'Numéros ou autres locaux privatifs' },
      { k: 'communs', label: 'Locaux et équipements à usage commun', type: 'cases', options: ['Garage à vélo', 'Ascenseur', 'Espaces verts', 'Aires et équipements de jeux', 'Laverie', 'Local poubelle', 'Gardiennage'] },
      { k: 'communsAutre', label: 'Autres prestations et services collectifs' },
      { k: 'tv', label: 'Modalités de réception de la télévision' },
      { k: 'internet', label: 'Modalités de raccordement Internet' },
    ],
  },
  {
    id: 'duree', titre: 'III. Date de prise d’effet et durée du contrat', champs: [
      { k: 'dateEffet', label: 'Date de prise d’effet du contrat', type: 'date', obligatoire: true },
      { k: 'duree', label: 'Durée du contrat', type: 'choix', options: ['1 an', '9 mois (location à un étudiant)'], obligatoire: true },
    ],
    texte: 'À l’exception des locations consenties à un étudiant pour une durée de 9 mois, les contrats de location de logements meublés sont reconduits tacitement à leur terme pour une durée d’un an et dans les mêmes conditions. Le locataire peut mettre fin au bail à tout moment, après avoir donné congé. Le bailleur peut, quant à lui, mettre fin au bail à son échéance et après avoir donné congé, soit pour reprendre le logement en vue de l’occuper lui-même ou une personne de sa famille, soit pour le vendre, soit pour un motif sérieux et légitime. Les contrats de locations meublées consenties à un étudiant pour une durée de 9 mois ne sont pas reconduits tacitement à leur terme et le locataire peut mettre fin au bail à tout moment, après avoir donné congé. Le bailleur peut, quant à lui, mettre fin au bail à son échéance et après avoir donné congé.',
  },
  {
    id: 'finances', titre: 'IV. Conditions financières', champs: [
      { k: 'loyer', label: 'Montant du loyer mensuel (hors charges)', type: 'number', suffixe: '€', obligatoire: true },
      { k: 'zone.evolution', label: 'Loyer soumis au décret fixant le montant maximum d’évolution des loyers à la relocation', type: 'oui-non' },
      { k: 'zone.reference', label: 'Loyer soumis au loyer de référence majoré fixé par arrêté préfectoral', type: 'oui-non' },
      { k: 'zone.refMontant', label: 'Montant du loyer de référence', type: 'number', suffixe: '€/m²', si: oui('zone.reference') },
      { k: 'zone.refMajore', label: 'Montant du loyer de référence majoré', type: 'number', suffixe: '€/m²', si: oui('zone.reference') },
      { k: 'zone.complement', label: 'Un complément de loyer est prévu', type: 'oui-non', si: oui('zone.reference') },
      { k: 'zone.complementBase', label: 'Montant du loyer de base', type: 'number', suffixe: '€', si: oui('zone.complement') },
      { k: 'zone.complementMontant', label: 'Montant du complément de loyer', type: 'number', suffixe: '€', si: oui('zone.complement') },
      { k: 'zone.complementJustif', label: 'Caractéristiques justifiant le complément de loyer', type: 'textarea', si: oui('zone.complement') },
      { k: 'dernier.existe', label: 'Le précédent locataire a quitté le logement moins de 18 mois avant la signature', type: 'oui-non' },
      { k: 'dernier.montant', label: 'Dernier loyer acquitté par le précédent locataire', type: 'number', suffixe: '€', si: oui('dernier.existe') },
      { k: 'dernier.dateVersement', label: 'Date de versement', type: 'date', si: oui('dernier.existe') },
      { k: 'dernier.dateRevision', label: 'Date de la dernière révision du loyer', type: 'date', si: oui('dernier.existe') },
      { k: 'revision.date', label: 'Date de révision annuelle du loyer (jour/mois)', aide: 'Par exemple 01/01, ou la date anniversaire du bail.' },
      { k: 'revision.irl', label: 'Trimestre de référence de l’IRL', aide: 'Par exemple : 3e trimestre 2026.' },
      { k: 'charges.modalite', label: 'Modalité de règlement des charges récupérables', type: 'choix', options: ['Provisions sur charges avec régularisation annuelle', 'Paiement périodique des charges sans provision', 'Forfait de charges'], obligatoire: true },
      { k: 'charges.montant', label: 'Montant des provisions sur charges ou du forfait de charges', type: 'number', suffixe: '€ par mois' },
      { k: 'paiement.jour', label: 'Le loyer est payé d’avance, mensuellement, et dû avant le (jour du mois)', type: 'number', obligatoire: true },
    ],
  },
  {
    id: 'travaux', titre: 'V. Travaux', champs: [
      { k: 'travaux.depuis', label: 'Travaux d’amélioration ou de mise en conformité depuis le dernier bail (nature et montant)', type: 'textarea' },
      { k: 'travaux.majoration', label: 'Majoration du loyer en cours de bail consécutive à des travaux du bailleur', type: 'textarea' },
      { k: 'travaux.diminution', label: 'Diminution de loyer consécutive à des travaux du locataire', type: 'textarea' },
    ],
  },
  {
    id: 'garanties', titre: 'VI. Garanties', champs: [
      { k: 'depot', label: 'Dépôt de garantie', type: 'number', suffixe: '€', obligatoire: true, aide: 'Au plus deux mois de loyer hors charges pour un meublé.' },
    ],
  },
  {
    id: 'solidarite', titre: 'VII. Clause de solidarité', champs: [],
    texte: 'Pour l’exécution de toutes les obligations du présent contrat en cas de pluralité de locataires, il y aura solidarité et indivisibilité entre eux.',
  },
  {
    id: 'resolutoire', titre: 'VIII. Clause résolutoire', champs: [],
    texte: 'Le présent contrat sera résilié de plein droit :\n- en cas de défaut de paiement du loyer, des provisions de charge, ou de la régularisation annuelle de charge ;\n- en cas de défaut de versement du dépôt de garantie ;\n- en cas de défaut d’assurance des risques locatifs par le locataire ;\n- en cas de trouble de voisinage constaté par une décision de justice.',
  },
  {
    id: 'honoraires', titre: 'IX. Honoraires de location', champs: [
      { k: 'honoraires', label: 'Détail et répartition des honoraires (seulement si un professionnel mandaté et rémunéré intervient)', type: 'textarea' },
    ],
    siTexte: (c) => !!c.honoraires,
    texte: 'Il est rappelé les dispositions du I de l’article 5 de la loi du 6 juillet 1989 : la rémunération des personnes mandatées pour se livrer ou prêter leur concours à l’entremise ou à la négociation d’une mise en location est à la charge exclusive du bailleur, à l’exception des honoraires liés à la visite du preneur, à la constitution de son dossier, à la rédaction du bail et à l’établissement de l’état des lieux d’entrée, qui sont partagés entre le bailleur et le preneur. Le montant imputé au preneur ne peut excéder celui imputé au bailleur et demeure inférieur ou égal aux plafonds fixés par voie réglementaire.',
  },
  {
    id: 'conditions', titre: 'X. Autres conditions particulières', champs: [
      { k: 'conditions', label: 'Conditions particulières', type: 'textarea' },
    ],
  },
  {
    id: 'annexes', titre: 'XI. Annexes', champs: [
      {
        k: 'annexes', label: 'Pièces annexées au contrat', type: 'cases', options: [
          ANNEXE_EDL,
          'Notice d’information relative aux droits et obligations des locataires et des bailleurs',
          'Diagnostic de performance énergétique',
          'Constat de risque d’exposition au plomb (immeubles d’avant 1949)',
          'État de l’installation intérieure d’électricité et de gaz',
          'État des risques et pollutions',
          'Diagnostic bruit',
          'Extrait du règlement de copropriété',
          'Attestation d’assurance des risques locatifs',
          'Acte de cautionnement',
        ],
      },
    ],
  },
  {
    id: 'signature', titre: 'Signature', champs: [
      { k: 'lieu', label: 'Fait à', obligatoire: true },
    ],
  },
]

const TOUS = SECTIONS.flatMap((s) => s.champs)

export const visible = (ch: Champ, c: Champs) => !ch.si || ch.si(c)
export const rempli = (v: Valeur) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== '')

/** Champs à compléter et règles à respecter avant la signature. */
export function controlerBail(c: Champs): string[] {
  const manque = TOUS.filter((ch) => ch.obligatoire && visible(ch, c) && !rempli(c[ch.k])).map((ch) => ch.label)
  const loyer = Number(c.loyer) || 0
  if (loyer && Number(c.depot) > 2 * loyer) manque.push(`Le dépôt de garantie dépasse deux mois de loyer hors charges (${2 * loyer} €)`)
  if (c['charges.modalite'] && c['charges.modalite'] !== 'Paiement périodique des charges sans provision' && !rempli(c['charges.montant'])) {
    manque.push('Montant des provisions ou du forfait de charges')
  }
  if (c['logement.dpe'] === 'G') manque.push('Un logement classé G au DPE ne peut plus être proposé à la location (critère de décence depuis 2025)')
  return manque
}

// ---------- Préremplissage depuis le logement et l'état des lieux d'entrée ----------

/** Éléments de structure, décrits dans l'état des lieux mais qui ne sont pas des équipements. */
const STRUCTURE = /^(sol|murs?|plafond|portes?|porte palière.*|prises? .*|prises électriques|interrupteurs?|éclairage|fenêtres?|plinthes|crédence)$/i

/** Liste des équipements présents, pièce par pièce, d'après l'état des lieux d'entrée. */
export async function equipementsDepuisEdl(edlId: string): Promise<string> {
  const doc = await construireDocument(edlId)
  if (!doc) return ''
  const lignes: string[] = []
  for (const p of doc.pieces) {
    const els = p.elements
      .filter((e) => e.present !== false && !STRUCTURE.test(e.nom.trim()))
      .map((e) => {
        const q = e.quantite ?? e.quantiteAttendue
        return q > 1 ? `${e.nom} (${q})` : e.nom
      })
    if (els.length) lignes.push(`${p.nom} : ${els.join(', ')}`)
  }
  return lignes.join('\n')
}


/** Équipements attendus, pièce par pièce, d'après l'inventaire de référence du logement. */
export async function equipementsDepuisInventaire(logementId: string): Promise<string> {
  const [pieces, elements] = await Promise.all([
    db.pieces.where('logementId').equals(logementId).sortBy('ordre'),
    db.elements.where('logementId').equals(logementId).sortBy('ordre'),
  ])
  return pieces.map((p) => {
    const els = elements.filter((e) => e.pieceId === p.id && !STRUCTURE.test(e.nom.trim()))
      .map((e) => (e.quantite > 1 ? `${e.nom} (${e.quantite})` : e.nom))
    return els.length ? `${p.nom} : ${els.join(', ')}` : ''
  }).filter(Boolean).join('\n')
}

/** Texte complet du champ « équipements » : en-tête + liste pièce par pièce. */
export async function texteEquipements(logementId: string): Promise<string> {
  const pieces = await db.pieces.where('logementId').equals(logementId).toArray()
  const eau = pieces.filter((p) => ["Salle d'eau", 'WC'].includes(modeleDe(p.nom))).map((p) => p.nom)
  return [
    pieces.some((p) => modeleDe(p.nom) === 'Cuisine') && 'Cuisine équipée.',
    eau.length > 0 && `Installations sanitaires : ${eau.join(', ')}.`,
    'Logement meublé conformément au décret n° 2015-981 (inventaire et état détaillé du mobilier dans l’état des lieux d’entrée annexé).',
    '',
    await equipementsDepuisInventaire(logementId),
  ].filter((x) => x !== false).join('\n')
}

/** Crée un bail depuis le logement ; l'état des lieux d'entrée s'y rattachera une fois signé. */
export async function creerBail(logementId: string, edlEntreeId?: string): Promise<Bail> {
  const l = await db.logements.get(logementId)
  if (!l) throw new Error('Logement introuvable')
  const edl = edlEntreeId ? await db.edls.get(edlEntreeId) : undefined
  const parties = edl ?? { proprietaire: l.proprietaire, locataire: l.locataire, mandataire: l.mandataire }
  const pieces = await db.pieces.where('logementId').equals(l.id).toArray()
  const principales = pieces.filter((p) => ['Séjour', 'Chambre'].includes(modeleDe(p.nom))).length
  const contact = parties.locataire.contact ?? ''
  const annexes = (l.annexes ?? '').toLowerCase()
  const champs: Champs = {
    'bailleur.nom': parties.proprietaire.nom,
    'bailleur.adresse': parties.proprietaire.adresse,
    'bailleur.qualite': 'Personne physique',
    'mandataire.nom': parties.mandataire?.nom || undefined,
    'mandataire.adresse': parties.mandataire?.adresse || undefined,
    'locataire.nom': parties.locataire.nom,
    'locataire.email': contact.includes('@') ? contact : undefined,
    'logement.adresse': l.adresse,
    'logement.batiment': [l.etage && `étage ${l.etage}`, l.porte && `porte ${l.porte}`].filter(Boolean).join(', '),
    'logement.surface': l.surface ? Number(l.surface) : undefined,
    'logement.pieces': principales || undefined,
    'logement.equipements': await texteEquipements(l.id),
    destination: 'Usage d’habitation',
    accessoires: ['Cave', 'Parking', 'Garage'].filter((a) => annexes.includes(a.toLowerCase())),
    accessoiresDetail: l.annexes || undefined,
    dateEffet: (edl?.date ?? new Date().toISOString()).slice(0, 10),
    duree: '1 an',
    'charges.modalite': 'Provisions sur charges avec régularisation annuelle',
    'paiement.jour': 5,
    annexes: [
      ANNEXE_EDL,
      'Notice d’information relative aux droits et obligations des locataires et des bailleurs',
      'Diagnostic de performance énergétique',
      'État des risques et pollutions',
    ],
  }
  const bail: Bail = { id: uid(), logementId: l.id, edlEntreeId: edl?.id, champs, statut: 'brouillon', createdAt: Date.now() }
  await db.baux.add(bail)
  return bail
}

// ---------- Montant en lettres ----------

const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize']
const DIZAINES = ['', 'dix', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante']

function moinsDeCent(n: number): string {
  if (n <= 16) return UNITES[n]
  if (n < 20) return 'dix-' + UNITES[n - 10]
  if (n < 70) {
    const d = Math.floor(n / 10), u = n % 10
    return DIZAINES[d] + (u === 0 ? '' : u === 1 ? '-et-un' : '-' + UNITES[u])
  }
  if (n < 80) return n === 71 ? 'soixante-et-onze' : 'soixante-' + moinsDeCent(n - 60)
  if (n === 80) return 'quatre-vingts'
  return 'quatre-vingt-' + moinsDeCent(n - 80)
}
function moinsDeMille(n: number): string {
  const c = Math.floor(n / 100), r = n % 100
  const cent = c === 0 ? '' : c === 1 ? 'cent' : UNITES[c] + '-cent' + (r === 0 ? 's' : '')
  if (r === 0) return cent || 'zéro'
  return (cent ? cent + '-' : '') + moinsDeCent(r)
}
/** Écrit un montant en euros en toutes lettres (orthographe réformée, traits d'union). */
export function enLettres(montant: number): string {
  const euros = Math.floor(montant)
  const cents = Math.round((montant - euros) * 100)
  const mots = (n: number): string => {
    if (n < 1000) return moinsDeMille(n)
    if (n < 1_000_000) {
      const m = Math.floor(n / 1000), r = n % 1000
      const milliers = m === 1 ? 'mille' : moinsDeMille(m).replace(/(cent|vingt)s$/, '$1') + '-mille'
      return milliers + (r ? '-' + moinsDeMille(r) : '')
    }
    const M = Math.floor(n / 1_000_000), r = n % 1_000_000
    return (M === 1 ? 'un-million' : mots(M) + '-millions') + (r ? '-' + mots(r) : '')
  }
  let s = mots(euros) + (euros > 1 ? ' euros' : ' euro')
  if (cents) s += ' et ' + moinsDeCent(cents) + (cents > 1 ? ' centimes' : ' centime')
  return s
}

// ---------- Affichage d'une valeur ----------

export function texteValeur(ch: Champ, v: Valeur): string {
  if (!rempli(v)) return '—'
  if (ch.type === 'oui-non') return v ? 'Oui' : 'Non'
  if (Array.isArray(v)) return v.join(' ; ')
  if (ch.type === 'date') return new Date(String(v)).toLocaleDateString('fr-FR')
  if (ch.type === 'number' && /annee|jour/i.test(ch.k)) return String(v)
  if (ch.type === 'number') return `${Number(v).toLocaleString('fr-FR')}${ch.suffixe ? ' ' + ch.suffixe : ''}`
  return String(v)
}

// ---------- PDF ----------

const A4: [number, number] = [595.28, 841.89]
const M = 48
const GRIS = rgb(0.4, 0.4, 0.4)

export async function genererPdfBail(b: { champs: Champs; sigBailleur?: Signature; sigLocataire?: Signature; sigLocataire2?: Signature }, hash?: string, edlPdf?: Blob): Promise<Blob> {
  const c = b.champs
  const pdf = await PDFDocument.create()
  pdf.setTitle(`Contrat de location meublée – ${c['logement.adresse'] ?? ''}`)
  pdf.setLanguage('fr-FR')
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const jeu = new Set(font.getCharacterSet())
  const t = (s: string) => [...(s ?? '').replace(/[−–—]/g, '-').replace(/[  ]/g, ' ')]
    .filter((ch) => ch === '\n' || jeu.has(ch.codePointAt(0)!)).join('')
  let page: PDFPage = pdf.addPage(A4)
  let y = A4[1] - M
  const place = (h: number) => { if (y - h < M + 16) { page = pdf.addPage(A4); y = A4[1] - M } }
  const couper = (texte: string, f: PDFFont, taille: number, largeur: number) => {
    const lignes: string[] = []
    for (const para of t(texte).split('\n')) {
      let cur = ''
      for (const mot of para.split(' ')) {
        const essai = cur ? cur + ' ' + mot : mot
        if (f.widthOfTextAtSize(essai, taille) <= largeur) cur = essai
        else { if (cur) lignes.push(cur); cur = mot }
      }
      lignes.push(cur)
    }
    return lignes
  }
  const ecrire = (s: string, o: { taille?: number; gras?: boolean; x?: number; couleur?: ReturnType<typeof rgb> } = {}) => {
    const taille = o.taille ?? 9.5, f = o.gras ? bold : font, x = o.x ?? M
    for (const l of couper(s, f, taille, A4[0] - x - M)) {
      place(taille + 3)
      page.drawText(l, { x, y: y - taille, size: taille, font: f, color: o.couleur ?? rgb(0, 0, 0) })
      y -= taille + 3
    }
  }

  ecrire('CONTRAT DE LOCATION', { taille: 18, gras: true })
  ecrire('Logement meublé – titre Ier bis de la loi n° 89-462 du 6 juillet 1989', { couleur: GRIS })
  ecrire('Contrat type défini par le décret n° 2015-587 du 29 mai 2015', { couleur: GRIS })
  y -= 8

  for (const s of SECTIONS) {
    if (s.id === 'signature') continue
    place(40); y -= 8
    ecrire(s.titre, { taille: 12, gras: true }); y -= 2
    const avant = y
    for (const ch of s.champs) {
      if (!visible(ch, c)) continue
      const v = c[ch.k]
      if (ch.k === 'logement.energieMin' || ch.k === 'logement.energieMax') continue
      if (ch.k === 'logement.energieAnnee') {
        const e = (k: string) => rempli(c[k]) ? `${Number(c[k]).toLocaleString('fr-FR')} €` : '…'
        ecrire(`Montant estimé des dépenses annuelles d’énergie pour un usage standard : entre ${e('logement.energieMin')} et ${e('logement.energieMax')} (prix de l’énergie de l’année de référence ${c['logement.energieAnnee'] ?? '…'})`)
        continue
      }
      if (!ch.obligatoire && !rempli(v) && ch.type !== 'oui-non') continue
      if (ch.type === 'cases' && Array.isArray(v)) {
        ecrire(`${ch.label} :`, { gras: true })
        for (const x of v) {
          const edlAnnexe = x.startsWith('État des lieux d’entrée')
          ecrire(`[X] ${edlAnnexe ? ANNEXE_EDL + (edlPdf ? ' (joint à la fin de ce document)' : ' (établi lors de la remise des clés)') : x}`, { x: M + 12 })
        }
        continue
      }
      let txt = ch.type === 'oui-non' && !rempli(v) ? 'Non' : texteValeur(ch, v)
      if (ch.k === 'depot' && rempli(v)) txt += ` (en toutes lettres : ${enLettres(Number(v))}), correspondant à ${(Number(v) / (Number(c.loyer) || 1)).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} mois de loyer hors charges`
      ecrire(`${ch.label} : ${txt}`)
    }
    if (y === avant && !s.texte) ecrire('Néant.')
    if (s.id === 'finances') {
      const loyer = Number(c.loyer) || 0
      const charges = c['charges.modalite'] === 'Paiement périodique des charges sans provision' ? 0 : Number(c['charges.montant']) || 0
      ecrire(`Montant total dû pour un mois de location : ${(loyer + charges).toLocaleString('fr-FR')} €, soit loyer ${loyer.toLocaleString('fr-FR')} € et charges récupérables ${charges.toLocaleString('fr-FR')} €.`, { gras: true })
    }
    if (s.texte && (!s.siTexte || s.siTexte(c))) ecrire(s.texte, { taille: 8.5, couleur: GRIS })
  }

  // Signatures
  place(170); y -= 14
  ecrire(`Fait à ${c.lieu ?? '…'}, le ${new Date((b.sigLocataire ?? b.sigBailleur)?.date ?? Date.now()).toLocaleDateString('fr-FR')}, en autant d’exemplaires originaux que de signataires, dont un remis à chacun.`)
  y -= 6
  const sigs = [
    { titre: 'Le bailleur (ou son mandataire)', s: b.sigBailleur },
    { titre: 'Le locataire', s: b.sigLocataire },
    ...(c['locataire2.nom'] ? [{ titre: 'Le second locataire', s: b.sigLocataire2 }] : []),
  ]
  const larg = (A4[0] - 2 * M) / sigs.length
  const top = y
  for (let i = 0; i < sigs.length; i++) {
    const x = M + i * larg
    page.drawText(t(sigs[i].titre), { x, y: top - 10, size: 9.5, font: bold })
    const s = sigs[i].s
    if (s) {
      page.drawText(t('« Lu et approuvé »'), { x, y: top - 24, size: 9, font })
      page.drawText(t(`${s.nom} – ${new Date(s.date).toLocaleString('fr-FR')}`), { x, y: top - 36, size: 8, font })
      const png = await pdf.embedPng(s.png)
      const sc = Math.min((larg - 10) / png.width, 70 / png.height)
      page.drawImage(png, { x, y: top - 42 - png.height * sc, width: png.width * sc, height: png.height * sc })
    }
  }
  y = top - 130

  // Annexe : état des lieux d'entrée (pages du PDF signé)
  if (edlPdf) {
    const src = await PDFDocument.load(await edlPdf.arrayBuffer())
    const pages = await pdf.copyPages(src, src.getPageIndices())
    pages.forEach((p) => pdf.addPage(p))
  }

  const toutes = pdf.getPages()
  const nbBail = edlPdf ? toutes.length - (await PDFDocument.load(await edlPdf.arrayBuffer())).getPageCount() : toutes.length
  toutes.forEach((pg, i) => {
    if (i < nbBail) {
      pg.drawText(`Bail – page ${i + 1}/${nbBail}`, { x: A4[0] - M - 70, y: 22, size: 7.5, font, color: GRIS })
      pg.drawText(t(hash ? `Empreinte SHA-256 : ${hash}` : 'Document provisoire – non signé'), { x: M, y: 22, size: 6.5, font, color: GRIS })
    } else {
      pg.drawText('Annexe au bail : état des lieux d’entrée', { x: A4[0] / 2 - 75, y: A4[1] - 18, size: 7.5, font, color: GRIS })
    }
  })
  return new Blob([(await pdf.save()) as BlobPart], { type: 'application/pdf' })
}

/** Fige le bail signé, calcule l'empreinte (contenu + empreinte de l'état des lieux annexé) et enregistre le PDF. */
export async function verrouillerBail(bailId: string) {
  const b = await db.baux.get(bailId)
  if (!b) throw new Error('Bail introuvable')
  // L'état des lieux d'entrée n'est inclus que s'il est déjà signé ; sinon il sera rattaché ensuite.
  const edl = b.edlEntreeId ? await db.edls.get(b.edlEntreeId) : undefined
  const edlPdf = edl?.statut === 'signe' && edl.hash ? await lirePdf('edls', edl.id) : undefined
  const inclus = edlPdf ? edl : undefined
  const snapshot = JSON.stringify({ champs: b.champs, sigBailleur: b.sigBailleur, sigLocataire: b.sigLocataire, sigLocataire2: b.sigLocataire2, edlEntreeHash: inclus?.hash })
  const hash = await sha256Hex(new TextEncoder().encode(snapshot))
  const pdf = await genererPdfBail(b, hash, edlPdf)
  await db.baux.update(bailId, { statut: 'signe', snapshot, hash, pdf, edlInclus: !!inclus })
}

/** Dossier complet : PDF du bail signé suivi de l'état des lieux d'entrée signé. */
export async function dossierComplet(bail: Bail): Promise<Blob | undefined> {
  const bailPdf = await lirePdf('baux', bail.id)
  if (!bailPdf) return undefined
  const edl = bail.edlEntreeId ? await db.edls.get(bail.edlEntreeId) : undefined
  const edlPdf = edl?.statut === 'signe' && !bail.edlInclus ? await lirePdf('edls', edl.id) : undefined
  if (!edlPdf) return bailPdf
  const out = await PDFDocument.load(await bailPdf.arrayBuffer())
  const src = await PDFDocument.load(await edlPdf.arrayBuffer())
  for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p)
  return new Blob([(await out.save()) as BlobPart], { type: 'application/pdf' })
}

export function nomFichierBail(c: Champs) {
  const nom = String(c['locataire.nom'] ?? 'locataire').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 30)
  return `Bail-meuble-${nom}-${String(c.dateEffet ?? '').slice(0, 10)}.pdf`
}
