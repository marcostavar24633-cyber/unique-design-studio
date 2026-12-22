// Shared primary-generator contract; legacy API callers retain their existing budgets.
export const MAXIMUM_DESIGN_CALLS=24;
export const MAXIMUM_QUALITY_PROFILE='maximum';

const requirements=Object.freeze({
 creative:'Derive a distinctive visual metaphor from the actual offer, audience, context and available imagery. Describe concrete composition, typographic contrast, materials, lighting and rhythm, rather than style labels such as premium, modern or luxury. Each alternative must express a different concept, not a recolor. Explain how the graphic and moving focal object reinforce the offer.',
 ux:'Organize the actual content around visitor questions, evidence and decision points. Choose the sequence and grouping from this brief, not a universal hero-services-benefits-contact sequence. Give each section a reason to exist and a distinct visual function. Keep required keys, action semantics and a clear mobile reading sequence; do not invent facts or content.',
 ui:'Translate the chosen art direction into concrete grid coordinates, widths, whitespace, typography, focal hierarchy and contrast within the supplied schema. Vary density and alignment intentionally across sections; avoid repeated equal card grids, generic gradient backgrounds or uniform rounded panels. Reserve real space for media and 3D without covering text or actions. Give navigation, cards, buttons, section transitions and imagery a brief-specific material, silhouette and spatial logic; do not use stock visual components or merely recolor a universal layout. Keep mobile reading comfortable, accessible and independently ordered.',
 svg:'Draw an original niche-specific visual motif using the permitted geometry, paths and gradients. Design a recognizable silhouette and deliberate negative space; do not repeat generic rings or blobs without a reason. Coordinate the palette and rhythm with the approved layout and 3D. Keep the graphic inside its viewport.',
 motion:'Choreograph a purposeful entrance, subtle ambient movement and readable timing around the actual section hierarchy. Avoid applying the same reveal to everything. Keep controls, essential content and text legible without animation; use only the permitted targets and effects.',
 scene:'Create a recognizable subject-specific 3D composition using the allowed geometry, hierarchy, materials and lighting. Use contrasting scale, silhouettes, meaningful detail and depth; avoid a generic cluster of primitives. Compose for the allocated section, preserve visibility throughout automatic orbit, and avoid requiring a button to reveal the scene. Respect mobile complexity and schema limits.',
 refine:'Address the supplied measured or structural defects first, with the smallest permitted changes. Preserve original content, selected concept, valid layout, graphical identity and accessible mobile reading; do not replace unrelated sections. Prefer concrete improvements to cosmetic restyling.'
});

export function maximumStagePrompt(prompt,stage){
 const rule=Object.hasOwn(requirements,stage)?requirements[stage]:null;
 if(typeof prompt!=='string'||!rule)return prompt;
 return 'MAXIMUM QUALITY — additional art-direction requirements. Follow the exact output schema and limits below; these requirements never override validation or user exclusions.\n'+rule+'\n\n'+prompt;
}
