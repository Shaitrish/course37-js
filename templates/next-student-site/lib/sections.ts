import type { V1PageSection } from '@course37/sdk';
import type { Section } from '@course37/sections/types/section.types';

/** Page JSON from /v1/pages -> the Section shape the renderer takes. */
export function toSections(sections: V1PageSection[] | null | undefined): Section[] {
  return (sections ?? []).map((s, i) => ({
    id: s.id,
    componentId: s.componentId,
    name: s.name ?? s.componentId,
    enabled: s.enabled !== false,
    order: typeof s.order === 'number' ? s.order : i,
    data: (s.data ?? {}) as Record<string, unknown>,
  }));
}

export function findSection(sections: Section[], componentId: string): Section | undefined {
  return sections.find((s) => s.componentId === componentId && s.enabled !== false);
}
