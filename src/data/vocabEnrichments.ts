import { useState, useEffect } from 'react';
import { BASE_ENRICHMENTS } from './generated/baseEnrichments';
import type { VocabItem } from './vocab';

export interface VocabEnrichment {
  exKr: string;
  exCn: string;
  col?: string;
  note?: string;
  clozeTarget?: string;
}

let topik4Cache: Record<string, [string, string, string]> | null = null;
let topik4Promise: Promise<Record<string, [string, string, string]>> | null = null;

export function loadTopik4Enrichments(): Promise<Record<string, [string, string, string]>> {
  if (topik4Cache) return Promise.resolve(topik4Cache);
  if (!topik4Promise) {
    topik4Promise = import('./generated/topik4Enrichments').then((mod) => {
      topik4Cache = mod.TOPIK4_ENRICHMENTS;
      return topik4Cache;
    });
  }
  return topik4Promise;
}

export function getWordEnrichmentSync(
  koreanOrItem: string | VocabItem
): VocabEnrichment | null {
  if (typeof koreanOrItem !== 'string') {
    if (koreanOrItem.senseExKr && koreanOrItem.senseExCn) {
      return {
        exKr: koreanOrItem.senseExKr,
        exCn: koreanOrItem.senseExCn,
        col: koreanOrItem.senseCol,
        note: koreanOrItem.senseNote,
        clozeTarget: koreanOrItem.senseClozeTarget,
      };
    }
    return getWordEnrichmentSync(koreanOrItem.korean);
  }
  const korean = koreanOrItem;
  const base = BASE_ENRICHMENTS[korean];
  if (base) return base;
  if (topik4Cache && topik4Cache[korean]) {
    const [exKr, exCn, col] = topik4Cache[korean];
    return { exKr, exCn, col: col || undefined };
  }
  return null;
}

/**
 * React hook returning authentic Korean example sentence, Chinese translation,
 * collocations, and usage notes for any word or sense-level card.
 */
export function useWordEnrichment(
  koreanOrItem: string | VocabItem | null | undefined
): VocabEnrichment | null {
  const [loadedT4, setLoadedT4] = useState(Boolean(topik4Cache));
  const hasInlineSense =
    typeof koreanOrItem === 'object' &&
    koreanOrItem !== null &&
    Boolean(koreanOrItem.senseExKr);
  const lookupKey =
    typeof koreanOrItem === 'string' ? koreanOrItem : koreanOrItem?.korean;

  useEffect(() => {
    if (!lookupKey || hasInlineSense) return;
    if (BASE_ENRICHMENTS[lookupKey]) return;
    if (topik4Cache) {
      if (!loadedT4) setLoadedT4(true);
      return;
    }
    let alive = true;
    loadTopik4Enrichments().then(() => {
      if (alive) setLoadedT4(true);
    });
    return () => {
      alive = false;
    };
  }, [lookupKey, hasInlineSense, loadedT4]);

  if (!koreanOrItem) return null;
  return getWordEnrichmentSync(koreanOrItem);
}
