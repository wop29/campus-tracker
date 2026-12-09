'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loading } from '@/components/ui';
import { CompareView } from '@/components/schools/compare';
import { ResearchView } from '@/components/schools/research';
import { CatalogueView } from '@/components/schools/catalogue';

// ?view=find (default) researched catalogue · saved: the student's saved schools (mine, portfolio and all are older links) · compare · research
function Switch() {
  const view = useSearchParams().get('view');
  if (view === 'compare') return <CompareView />;
  if (view === 'research') return <ResearchView />;
  // My list was folded into Find universities: its old addresses open the Saved view there.
  if (view === 'saved' || view === 'mine' || view === 'all' || view === 'portfolio') return <CatalogueView saved />;
  return <CatalogueView />;
}
export default function SchoolsPage() { return <Suspense fallback={<Loading />}><Switch /></Suspense>; }
