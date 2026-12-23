import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';
import { sanitizeOgImageUrl } from '@/utils/safeUrl';

export const dynamic = 'force-static';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const rawTitle = searchParams.get('title') || 'Pokémon GO Event Tracker';
    const title = rawTitle.trim().slice(0, 120) || 'Pokémon GO Event Tracker';
    const image = sanitizeOgImageUrl(searchParams.get('image'));

    return new ImageResponse(
      (
        <div
          style={{
            height: '100%',
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#0F1A2B',
            backgroundImage: 'linear-gradient(165deg, #17325A 0%, #0F1A2B 55%, #0B1120 100%)',
            color: '#FFFFFF',
            fontFamily: 'sans-serif',
            padding: '40px',
            textAlign: 'center',
          }}
        >
          {image && (
            <img
              src={image}
              alt={title}
              style={{
                width: '180px',
                height: '180px',
                borderRadius: '24px',
                marginBottom: '24px',
                objectFit: 'cover',
                boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
              }}
            />
          )}
          <div
            style={{
              fontSize: 48,
              fontWeight: 800,
              color: '#FFCB05',
              textShadow: '0 3px 0 #2A75BB',
              marginBottom: '16px',
              maxWidth: '900px',
            }}
          >
            {title}
          </div>
          <div style={{ fontSize: 24, color: '#94a3b8' }}>
            Pokémon GO Event Tracker • pogoevents.app
          </div>
        </div>
      ),
      {
        width: 1200,
        height: 630,
      }
    );
  } catch {
    return new Response(`Failed to generate OG image`, { status: 500 });
  }
}
