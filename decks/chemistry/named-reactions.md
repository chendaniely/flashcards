---
deck: Named reactions
sides: [Name, Conditions, Steps, Reaction, Tags]
key: Name
tags: Tags
directions:
  - Name>Conditions,Steps,Reaction
  - Reaction>Name,Conditions,Steps
---
Name: Fischer esterification

Conditions: A carboxylic acid and an alcohol with a catalytic strong acid (H₂SO₄), heat. Reversible: excess alcohol, or removing water, drives it forward.

Steps:
1. The acid protonates the carbonyl oxygen, making the carbonyl carbon more electrophilic.
2. The alcohol attacks the carbonyl carbon, giving a tetrahedral intermediate.
3. A proton moves to one of the –OH groups.
4. Water leaves, re-forming the C=O.
5. Loss of a proton gives the ester and returns the acid catalyst.

Reaction: smiles:CC(=O)O.OCC>>CC(=O)OCC.O

Tags: carbonyl acid-catalysed

---
Name: Grignard addition to a ketone

Conditions: R–MgBr in dry diethyl ether or THF, then an aqueous acid workup (H₃O⁺). No water or alcohol before the workup: either destroys the Grignard reagent.

Steps:
1. The Grignard reagent is made first: CH₃Br and Mg in dry ether give CH₃MgBr.
2. Its nucleophilic carbon attacks the carbonyl carbon.
3. The C=O π bond breaks, giving a magnesium alkoxide.
4. The acid workup protonates the alkoxide: a ketone gives a tertiary alcohol.

Reaction: smiles:C[Mg]Br.CC(C)=O>>CC(C)(C)O

Tags: carbonyl organometallic

---
Name: Diels–Alder reaction

Conditions: A conjugated diene and a dienophile, heat. A concerted [4+2] cycloaddition; the diene must be s-cis. Electron-poor dienophiles and electron-rich dienes react faster.

Steps:
1. The diene takes the s-cis conformation.
2. Six π electrons move in one concerted step, through a cyclic six-membered transition state.
3. Two new σ bonds form at the diene's ends (C1 and C4), and a new π bond forms between C2 and C3.
4. The dienophile's stereochemistry is kept: cis groups stay cis in the ring.

Reaction: smiles:C=CC=C.C=C>>C1=CCCCC1

Tags: pericyclic cycloaddition

---
Name: SN2 substitution

Conditions: A strong nucleophile, a methyl or primary carbon (secondary reacts more slowly; tertiary not at all) with a good leaving group, a polar aprotic solvent (acetone, DMSO, DMF). Rate = k[substrate][nucleophile].

Steps:
1. The nucleophile approaches from the side opposite the leaving group (backside attack).
2. In one step, the C–Nu bond forms as the C–leaving group bond breaks.
3. The carbon's configuration inverts (Walden inversion).

Reaction: smiles:CBr.[OH-]>>CO.[Br-]

Tags: substitution

---
Name: Hydroboration–oxidation

Conditions: 1) BH₃·THF; 2) H₂O₂, NaOH. Anti-Markovnikov, syn addition, and no carbocation, so no rearrangements.

Steps:
1. BH₃ adds across the C=C in one concerted step: boron to the less substituted carbon, hydrogen to the more substituted one.
2. Both add to the same face of the double bond (syn addition).
3. H₂O₂ and NaOH replace the C–B bond with a C–OH bond, keeping the configuration.

Reaction: smiles:CC=C>B.OO>CCCO

Tags: alkenes addition

---
Name: Wittig reaction

Conditions: A phosphonium ylide (from a phosphonium salt and a strong base such as n-BuLi) and an aldehyde or ketone, in THF or ether. Unstabilised ylides give mostly Z-alkenes; stabilised ylides mostly E.

Steps:
1. The ylide's nucleophilic carbon adds to the carbonyl carbon.
2. The oxygen bonds to the phosphorus, closing a four-membered C–C–O–P ring, the oxaphosphetane.
3. The ring breaks apart into the alkene and triphenylphosphine oxide; the strong P=O bond drives the reaction.

Reaction: smiles:O=Cc1ccccc1.C=P(c1ccccc1)(c1ccccc1)c1ccccc1>>C=Cc1ccccc1.O=P(c1ccccc1)(c1ccccc1)c1ccccc1

Tags: carbonyl alkenes

---
Name: Aldol addition

Conditions: An aldehyde or ketone with α-hydrogens and a catalytic base (NaOH) in water or ethanol, cold. Heating instead dehydrates the product (aldol condensation) to an α,β-unsaturated carbonyl.

Steps:
1. The base removes an α-hydrogen, giving an enolate.
2. The enolate's α-carbon attacks the carbonyl carbon of a second molecule.
3. Water protonates the alkoxide, giving the β-hydroxy carbonyl and returning the hydroxide.

Reaction: smiles:CC=O.CC=O>>CC(O)CC=O

Tags: carbonyl enolates

---
Name: Friedel–Crafts acylation

Conditions: An aromatic ring and an acyl chloride with AlCl₃, at least one equivalent: the ketone product holds on to it. No rearrangements, and the ketone deactivates the ring, so it stops after one acylation.

Steps:
1. AlCl₃ takes the chloride from the acyl chloride, giving an acylium ion (R–C≡O⁺).
2. The aromatic ring attacks the acylium ion, giving a resonance-stabilised arenium ion.
3. AlCl₄⁻ removes the proton from the ring's sp³ carbon, restoring aromaticity and giving HCl and AlCl₃.

Reaction: smiles:c1ccccc1.CC(=O)Cl>>CC(=O)c1ccccc1.Cl

Tags: aromatic substitution

---
