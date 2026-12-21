import { qualityReport } from './quality.js';
// Публичный API движка Unique Design Studio.
import { buildConcept, registryEntry, upsertRegistry } from './concept.js';
import { renderSite } from './render.js';
import { auditSite } from './audit.js';
import { exportProject, normalizeProject } from './project.js';

export { applyManualOrder, buildConcept, buildBrandPalette, buildPalette, detectNiche, fingerprintOf, registryEntry, similarity, upsertRegistry } from './concept.js';
export { renderSite, renderCss } from './render.js';
export { createSeoArtifacts } from './seo-artifacts.js';
export { canvasFanPlacements } from './canvas.js';
export { auditSite } from './audit.js';
export { buildPrompt, withCustomPrompt } from './prompt.js';
export { PROMPT_MANAGER_KEY, PROMPT_MODULES, PROMPT_LIMITS, emptyPromptRegistry, normalizePromptRegistry, loadPromptRegistry, savePromptRegistry, activePrompt, savePromptVersion, activatePromptVersion, applyManagedPrompt, exportPromptRegistry, importPromptRegistry } from './prompt-manager.js';
export { autopilot, buildSpec, draftFromNiche, fromAiLanding } from './autopilot.js';
export { exportProject, normalizeProject, resolveArchitecture, tierOf, FORMAT_VERSION, TIERS } from './project.js';
export { ARCHETYPES, ARCHETYPE_IDS, DIRECTIONS, LEGACY_FAMILIES, LEGACY_LABELS, NAV_LABELS, NICHES, TYPES, SHAPES, WEB_FONTS } from './data.js';
export { contrast } from './color.js';
export { LIBRARY_KEY, normalizeLibrary, referencesFor } from './library.js';
export { analyzePage, buildProfile, stylesheetLinks, headingType } from './site-analysis.js';
export { runMarketIntelligence, MARKET_INTELLIGENCE_LIMIT } from './market-intelligence.js';
export { reviewDesign, applyApprovedDesignPatch, DESIGN_DIRECTOR_APPROVABLE_FIELDS } from './design-director.js';
export { prepareContentIntelligence, reviewGeneratedContent, CONTENT_INTELLIGENCE_MODULES } from './content-intelligence.js';
export { qualityReport, qualityStageStatus, applyAutoFixes, fixAndRecheck, CATEGORIES as QUALITY_CATEGORIES, SEVERITIES, SEVERITY_LABELS } from './quality.js';
export { runWorkflow, WORKFLOW_STAGES } from './workflow.js';
export { CASE_IMAGE_LIMIT, GALLERY_FRAMES, imageSlots, slotBrief, imageTaskPackage, reviewImageSet } from './image-director.js';
export { createVisualIdentity, listVisualIdentityOptions } from '../visual-identity.js';

/** Полный цикл: проект → концепция → HTML → аудит → запись реестра → JSON для экспорта. */
export function generate(input, options = {}) {
  const settings = options && typeof options === 'object' ? options : {};
  const registry = Array.isArray(settings.registry) ? settings.registry : [];
  const project = normalizeProject(input);
  const concept = buildConcept(project, { registry, neighbors: settings.neighbors });
  const html = renderSite(project, concept);
  const audit = auditSite(html, concept, project);
  const entry = registryEntry(project, concept);
  return { project, concept, html, audit, entry, registry: upsertRegistry(registry, entry), exported: exportProject(project, concept) };
}
export { BRANDS } from './brands.js';
export { nicheVisual, itemSubject, photoPrompt, translit } from './photo-brief.js';
export { MECHANICS, chooseMechanic } from './mechanics.js';
export { MASKS, DIVIDERS, chooseForms } from './forms.js';
export { TEXT_EFFECTS, chooseTextEffect } from './text-effects.js';
export { WEB_FONT_PAIRS, BUTTONS } from './data.js';
export { GRAPHIC_DIRECTIONS, chooseGraphicDirection } from './graphic-art-direction.js';
export { CINEMATIC_PRESETS, CINEMATIC_PRESET_IDS, chooseCinematicLayers, describeCinematicLayers } from './cinematic/visual-layers.js';
export { TRANSITIONS, TRANSITION_IDS, TRANSITION_LIMITS, chooseTransition, describeTransition } from './cinematic/transitions.js';
export { CARD_SHAPES, CARD_SHAPE_IDS, REVEALS, REVEAL_IDS, chooseVariety } from './variety.js';
export { PHOTO_COMPOSITIONS, choosePhotoComposition, photoCompositionCss } from './variety.js';
export { SECTION_COMPOSITIONS, chooseSectionCompositions, sectionCompositionsCss } from './variety.js';
export { CARD_EFFECTS, CARD_EFFECT_IDS, HERO_EFFECTS, HERO_EFFECT_IDS, chooseEffects, describeEffects } from './effects.js';
export { TYPE_STYLES, TYPE_STYLE_IDS, SECTION_LAYOUTS, SECTION_LAYOUT_IDS, TEXT_ANIMATIONS, BUTTON_ANIMATIONS, BUTTON_ANIMATION_IDS, chooseTypography } from './typography-layout.js';
export { directScene } from './cinematic/scene-director.js';
export { SCENE_PROFILES } from './cinematic/scene-profiles.js';
export { ART_DIRECTION_PRESETS, ART_DIRECTION_PRESET_IDS, applyArtDirectionPreset, validateArtDirectionPresets } from './art-direction-presets.js';

export { validateAiComposition, buildAiCompositionPrompt, generateAiComposition } from './ai-composition.js';

export { renderAiComposition } from './ai-composition-render.js';
export { reviewAiComposition } from './ai-composition-review.js';

/** Opt-in AI-first preview. Existing generate() remains the production fallback. */
export async function generateAiPreview(input, options = {}) {
  const { generateAiComposition, sanitizeLayoutIssues } = await import('./ai-composition.js');
  const { renderAiComposition } = await import('./ai-composition-render.js');
  const { reviewAiComposition } = await import('./ai-composition-review.js');
  const project = normalizeProject(input);
  const content = Object.fromEntries(Object.entries({title:project.title,description:project.description,about:project.aboutText}).filter(([,v])=>typeof v==='string' && v.trim()));
  if (project.images?.hero) content.hero = {src:project.images.hero,alt:project.images.heroAlt || ''};
  if (project.ctaUrl && project.cta) content.cta = {href:project.ctaUrl,label:project.cta};
  for (const group of ['services','advantages','process','faqs']) {
    const items = project[group];
    if (!Array.isArray(items)) continue;
    items.slice(0,12).forEach((item,i)=>{
      const key=group+'.'+i;
      if (item.title) content[key+'.title']=item.title;
      if (item.text) content[key+'.text']=item.text;
      if (item.price) content[key+'.price']=item.price;
      if (item.image) content[key+'.image']={src:item.image,alt:item.alt || item.title || ''};
    });
  }
  const brief = {brand:project.brand,niche:project.niche,audience:project.targetAudience,
    goal:project.primaryGoal,offer:project.mainOffer,tier:project.tier,character:project.brandCharacter,
    visualDirection:project.visualDirection,language:project.lang,content,requiredKeys:Object.keys(content).filter(k=>['title','description','cta'].includes(k)||k.startsWith('services.')&&!k.endsWith('.image'))};
  const modelBrief = {...brief,content:Object.fromEntries(Object.entries(content).map(([key,value])=>[
    key,value && typeof value==='object' && !Array.isArray(value)
      ? {role:Object.hasOwn(value,'src')?'image':'action',label:value.label,alt:value.alt}:value
  ]))};
  let budget, failureCode, failureStage, failureKind, failureDetails=[], stageUsage=[];
  const stages=new Set(['creative','ux','ui','ranking','cancelled']);
  const kinds=new Set(['stage-response','response-unavailable','invalid-json','invalid-layout','content-mismatch','architecture-mismatch','structural-review','cancelled']);
  async function send(task, settings={}) {
    const response=await (options.fetch||globalThis.fetch)(options.endpoint,{
      method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},
      body:JSON.stringify({task,brief:modelBrief,maxCalls:options.maxCalls,...settings}),signal:options.signal
    });
    const payload=await response.json();
    budget=payload?.budget;
    const entries=payload?.stageUsage ?? payload?.usage;
    if(Array.isArray(entries)) stageUsage=entries.slice(0,task==='ai-design-pipeline'?45:2);
    if(!response.ok){
      failureCode=payload?.code;
      failureStage=stages.has(payload?.stage)?payload.stage:undefined;
      failureKind=kinds.has(payload?.failureKind)?payload.failureKind:undefined;
      failureDetails=sanitizeLayoutIssues(payload?.failureDetails);
      throw new Error('AI design HTTP '+response.status);
    }
    return payload;
  }
  const request=options.request || (options.endpoint ? async()=> (await send('ai-composition')).composition : undefined);
  let result;
  if(options.pipeline && options.endpoint){
    try{
      const payload=await send('ai-design-pipeline',{
        svg:options.svg===true,motion:options.motion===true,scene:options.scene===true,
        compare:options.compare===true,...(options.compare===true?{variantCount:2}:{}),refine:options.refine===true
      });
      const design=payload.design;
      if(design?.source!=='ai'){failureStage='client-validation';throw new Error('AI pipeline unavailable');}
      const checked=await generateAiComposition(modelBrief,{request:async()=>design.composition});
      if(checked.source!=='ai'){failureStage='client-validation';failureKind=checked.failureKind;failureDetails=sanitizeLayoutIssues(checked.failureDetails);throw new Error('Invalid design');}
      const {validateCreativeDirection}=await import('./ai-creative-direction.js');
      const direction=validateCreativeDirection(design.direction).direction;
      const variant=Number.isInteger(design.variant)&&design.variant>0&&design.variant<=10?design.variant:1;
      const alternatives=[];
      if(options.compare && Array.isArray(design.alternatives)){
        const {layoutSignature}=await import('./ai-design-ranking.js');
        const seen=new Set([layoutSignature(checked.composition)]);
        const ids=new Set([variant]);
        for(const entry of design.alternatives.slice(0,9)){
          if(!Number.isInteger(entry?.variant)||entry.variant<1||entry.variant>10||ids.has(entry.variant))continue;
          const alt=await generateAiComposition(modelBrief,{request:async()=>entry.composition});
          if(alt.source!=='ai')continue;
          const review=reviewAiComposition(alt.composition,modelBrief);
          if(review.issues.some(i=>['critical','high'].includes(i.severity)))continue;
          const key=layoutSignature(alt.composition);
          if(seen.has(key))continue;
          ids.add(entry.variant);
          seen.add(key);
          alternatives.push({variant:entry.variant,composition:alt.composition,review,
            direction:validateCreativeDirection(entry.direction).direction});
        }
      }
      result={...checked,direction,variant,alternatives,architecture:design.architecture,
        warnings:Array.isArray(design.warnings)?design.warnings:[],assets:design.assets,
        ranking:design.ranking,refinement:design.refinement,usage:payload.usage};
    }catch{result={source:'unavailable',fallbackReason:'AI pipeline failed'};if(!failureStage&&!budget)failureStage='transport';}
  }else result=await generateAiComposition(modelBrief,{request});
  if(options.signal?.aborted)return {source:'cancelled',budget,stageUsage};
  const diagnostics={budget,stageUsage,failureCode,failureStage,failureKind:failureKind??result.failureKind,failureDetails:failureDetails.length?failureDetails:sanitizeLayoutIssues(result.failureDetails)};
  if (result.source === 'ai') {
    try {
      const {completeDepth}=await import('./ai-spatial-depth.js');
      const {generateProceduralScene}=await import('./procedural-scene.js');
      const depth=options.spatialDepth??project.passthrough.surfaceDepth??true;
      const sceneBrief=options.sceneBrief?.trim();
      const finish=(design,variant=0)=>{
        const completed=completeDepth(design,depth);
        if(options.scene!=='procedural'&&completed.assets?.spatial?.scene)return completed;
        const direction=variant?design.direction?.concept||project.visualDirection:project.visualDirection;
        const text=sceneBrief||[project.title,direction].filter(Boolean).join(', ')||project.brand;
        const spatial=generateProceduralScene(text.slice(0,1000),{niche:project.niche,brand:project.brand,variant,mobile:options.mobile===true,mode:'cinematic'});
        return {...completed,assets:{...completed.assets,spatial}};
      };
      result=finish(result);
      if(result.alternatives)result.alternatives=result.alternatives.map(design=>finish(design,design.variant));
      const base=renderAiComposition(result.composition,content);
      const rendered=result.assets?(await import('./ai-enrichment-render.js')).renderEnrichment(base,result.composition,result.assets,{interactive:options.interactive===true}):base;
      return {...result,...rendered,...diagnostics,warnings:[...(result.warnings??[]),...(rendered.warnings??[])],review:reviewAiComposition(result.composition,modelBrief),project,content};
    } catch {
      return {...diagnostics,failureStage:'rendering',source:'unavailable',fallbackReason:'AI rendering failed'};
    }
  }
  return {...diagnostics,source:'unavailable',fallbackReason:result.fallbackReason};
}

/** Compare a bounded set of design alternatives without mutating the source or registry. */
export function rankDesignVariants(input, options = {}) {
  const settings = options && typeof options === 'object' ? options : {};
  const normalized = normalizeProject(input);
  const source = settings.diverse && normalized !== input ? input : exportProject(normalized);
  const baseVariant = Number(source?.designVariant);
  const start = Number.isFinite(baseVariant) ? Math.max(0, Math.min(settings.diverse ? 1000000 : 999991, Math.trunc(baseVariant))) : 0;
  const count = Number.isInteger(settings.count) ? Math.max(1, Math.min(10, settings.count)) : 3;
  const variants = [];
  let ids = Array.from({length:count}, (_, index) => start + index);
  if (settings.diverse) {
    // Probe inexpensive concepts first. Render only the selected candidates.
    const seen = new Set(), seenVisual = new Set(), distinct = [], secondary = [], fallback = [];
    for (let offset = 0; offset < count * 2 && distinct.length < count; offset++) {
      const id = (start + offset) % 1000001;
      const concept = buildConcept(normalizeProject({...source,designVariant:id}), {
        registry:Array.isArray(settings.registry) ? settings.registry : [], neighbors:settings.neighbors
      });
      const fp = concept.uniquenessCheck.fingerprint;
      const key = JSON.stringify([fp.archetype, fp.placement]);
      const visual = JSON.stringify([key, fp.typeCharacter, fp.nav, fp.shape, fp.motif, fp.sectionLayout, fp.sectionOrder]);
      if (!seen.has(key)) distinct.push(id);
      else if (!seenVisual.has(visual)) secondary.push(id);
      else fallback.push(id);
      seen.add(key);
      seenVisual.add(visual);
    }
    ids = distinct.concat(secondary, fallback).slice(0,count);
  }
  for (const variant of ids) {
    const generated = generate({ ...source, designVariant: variant }, settings);
    const quality = qualityReport(generated);
    const compared = generated.concept.uniquenessCheck?.comparedWith;
    const similarity = (Array.isArray(compared) ? compared : []).reduce((max, entry) => Number.isFinite(entry?.similarity) ? Math.max(max, entry.similarity) : max, 0);
    variants.push({ variant, generated, quality, similarity });
  }
  variants.sort((a, b) => a.quality.counts.critical - b.quality.counts.critical
    || a.quality.counts.high - b.quality.counts.high
    || b.quality.score - a.quality.score
    || a.similarity - b.similarity || a.variant - b.variant);
  const [best, second] = variants;
  const reason = !second ? 'single'
    : best.quality.counts.critical !== second.quality.counts.critical ? 'critical'
    : best.quality.counts.high !== second.quality.counts.high ? 'high'
    : best.quality.score !== second.quality.score ? 'score'
    : best.similarity !== second.similarity ? 'similarity' : 'tie';
  return { recommended: best, variants, reason };
}

export { editAiComposition } from './ai-composition-edit.js';

// Validated AI 3D scene editing API
export { validateScene, generateScene } from './ai-scene.js';
export { editSceneObject, serializeScene } from './ai-scene-editor.js';
export { createSceneHistory } from './ai-scene-history.js';
export { selectSceneObject, nudgeSelectedObject, sceneEditorKeyAction, createScenePointerController } from './ai-scene-interaction.js';
export { getSelectedObjectProperties, updateSelectedObjectProperty, createPropertyControlModel } from './ai-scene-properties.js';
export { mountInteractiveScene } from './ai-scene-interactive.js';

export { applySceneGizmo, sceneGizmoModel } from './ai-scene-gizmos.js';

export { createSceneEditorSession } from './ai-scene-session.js';

export { exportSceneProject, importSceneProject } from './ai-scene-project.js';

export { createSceneProjectStore, createBrowserSceneProjectStore } from './ai-scene-project-store.js';

export { createSceneAutosave } from './ai-scene-autosave.js';

export { createProjectAutosave } from './ai-scene-project-autosave.js';

