import type { Metadata } from 'next';
import { RenderInfographicClient } from '@/components/RenderInfographicClient';

export const metadata: Metadata = {
  title: 'Infographic Render | PoGo Events',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function RenderInfographicPage() {
  return <RenderInfographicClient />;
}
