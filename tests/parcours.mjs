// Parcours complet : logement, entrée signée, sortie avec écarts, sauvegarde.
// Lance : npm run test:parcours (utilise le Google Chrome installé).
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdirSync } from 'node:fs'
const OUT = 'tests/resultats'
mkdirSync(OUT, { recursive: true })
const serveur = await preview({ preview: { port: 4174 } })
const B = 'http://localhost:4174/'
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
const page = await ctx.newPage()
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()) })
page.on('dialog', (d) => { console.log('DIALOG', d.message()); d.type() === 'prompt' ? d.accept('SUPPRIMER') : d.accept() })
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: false })

await page.goto(B)
await page.getByRole('link', { name: 'Nouveau logement' }).click()
await page.getByLabel('Nom court (pour vous)').fill('Studio test')
await page.getByLabel('Adresse *').fill('12 rue des Lilas, 75011 Paris')
await page.locator('label.champ', { hasText: 'Nom' }).nth(1).locator('input').fill('Jean Bailleur')
await page.locator('label.champ', { hasText: 'Domicile' }).locator('input').fill('3 avenue Foch, Lyon')
await page.locator('section', { hasText: 'Locataire' }).locator('label.champ', { hasText: 'Nom' }).locator('input').fill('Marie Locataire')
await shot('01-fiche')
await page.getByRole('button', { name: /Créer et préparer/ }).click()
await page.waitForSelector('text=Mobilier obligatoire du meublé (11/11)')
await shot('02-inventaire')

async function faireVisite(modif) {
  await page.waitForSelector('text=éléments vus')
  const pieces = await page.locator('nav.liste a').allTextContents()
  const nbPieces = pieces.length - 3
  for (let i = 0; i < nbPieces; i++) {
    await page.locator('nav.liste a').nth(i + 1).click()
    await page.waitForSelector('.element')
    if (i === 0) {
      // premier élément : ouvert automatiquement
      if (modif) {
        await page.getByRole('button', { name: 'Présent' }).click()
        await page.getByRole('button', { name: 'Mauvais' }).click()
        await page.getByRole('button', { name: 'Tache' }).click()
      } else {
        await page.getByRole('button', { name: 'Présent' }).click()
        await page.getByRole('button', { name: 'Neuf' }).click()
        await page.locator('input[capture]').setInputFiles('tests/photo.jpg')
        await page.waitForSelector('.vignette img')
        // Compléter la pièce pendant la visite
        await page.getByRole('button', { name: 'Ajouter un élément' }).click()
        await page.getByRole('button', { name: '+ Radiateur' }).click()
        await page.waitForSelector('.element-tete:has-text("Radiateur")')
        await shot('03b-ajout-element')
      }
      await shot(modif ? '05-element-sortie' : '03-element')
    }
    await page.getByRole('button', { name: 'Tout le reste en bon état' }).click()
    await page.waitForTimeout(300)
    await page.getByRole('button', { name: 'Retour' }).click()
  }
  await page.getByRole('link', { name: /^Compteurs/ }).click()
  await page.waitForSelector('input[inputmode=decimal]')
  const inputs = page.locator('input[inputmode=decimal]')
  for (let i = 0; i < await inputs.count(); i++) await inputs.nth(i).fill(String(1000 + i + (modif ? 500 : 0)))
  await page.getByRole('button', { name: 'Retour' }).click()
  await page.getByRole('link', { name: /^Clés/ }).click()
  await page.getByRole('button', { name: /Toutes les clés/ }).click()
  if (modif) await page.getByRole('button', { name: 'Moins' }).first().click()
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: 'Retour' }).click()
  await shot(modif ? '06-visite-sortie' : '04-visite')
}

async function signer(prefix) {
  await page.getByRole('link', { name: 'Relire et signer' }).click()
  await page.waitForSelector('text=Contrôle des mentions')
  const ko = await page.locator('.coches li.ko').allTextContents()
  console.log(prefix, 'contrôles KO:', ko)
  await shot(prefix + '-controles')
  for (const n of [0, 1]) {
    const c = page.locator('.signature canvas').first()
    await c.waitFor(); await c.scrollIntoViewIfNeeded()
    const b = await c.boundingBox()
    await page.mouse.move(b.x + 20, b.y + 100); await page.mouse.down()
    await page.mouse.move(b.x + 120, b.y + 40, { steps: 8 }); await page.mouse.move(b.x + 220, b.y + 120, { steps: 8 }); await page.mouse.up()
    await page.getByRole('button', { name: 'Valider la signature' }).click()
    await page.waitForTimeout(500)
  }
  await page.waitForSelector('text=Empreinte SHA-256', { timeout: 30000 })
  await shot(prefix + '-document')
  console.log(prefix, 'hash', await page.locator('code.empreinte').textContent())
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Partager ou télécharger/ }).click()])
  await dl.saveAs(`${OUT}/${prefix}.pdf`)
}

await page.goto(B)
await page.getByRole('link', { name: 'Nouvel état des lieux' }).click()
await page.getByRole('button', { name: 'Continuer' }).click()
await page.getByRole('button', { name: 'Commencer la visite' }).click()
await faireVisite(false)
await signer('entree')

await page.goto(B)
await shot('07-accueil')
await page.getByRole('link', { name: 'Nouvel état des lieux' }).click()
await page.waitForSelector('text=Sera comparé')
await page.getByRole('button', { name: 'Continuer' }).click()
await page.getByLabel('Nouvelle adresse du locataire *').fill('8 rue Neuve, 33000 Bordeaux')
await page.getByRole('button', { name: 'Commencer la visite' }).click()
await faireVisite(true)
await page.getByRole('link', { name: /Écarts/ }).click()
await page.waitForSelector('text=Synthèse des écarts')
await shot('08-ecarts')
console.log('écarts:', await page.locator('.carte h2').allTextContents())
await page.getByRole('button', { name: 'Retour' }).click()
await signer('sortie')

await page.goto(B + '#/sauvegarde')
const [z] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter une sauvegarde' }).click()])
await z.saveAs(`${OUT}/sauvegarde.zip`)
await page.waitForTimeout(500)
await shot('09-sauvegarde')
// Suppression : un brouillon créé par erreur, puis la sortie signée
await page.goto(B)
await page.getByRole('link', { name: 'Nouvel état des lieux' }).click()
await page.getByRole('button', { name: 'Continuer' }).click()
await page.getByRole('button', { name: 'Commencer la visite' }).click()
await page.getByRole('button', { name: 'Supprimer cet état des lieux' }).click()
await page.waitForSelector('text=Mes logements')
await page.getByRole('link', { name: /Sortie signée/ }).click()
await page.getByRole('button', { name: 'Supprimer cet état des lieux' }).click()
await page.waitForSelector('text=Mes logements')
const restants = await page.locator('.ligne-lien').allTextContents()
console.log('après suppression :', restants)
if (restants.length !== 1 || !restants[0].startsWith('Entrée signée')) throw new Error('Suppression incorrecte')
await browser.close()
await serveur.close()
console.log('Parcours OK. Captures et PDF dans', OUT)
