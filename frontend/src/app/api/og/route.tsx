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
            padding: '44px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
              height: '100%',
              borderRadius: '28px',
              background: 'linear-gradient(160deg, #1E3354 0%, #18253D 100%)',
              border: '3px solid #2F456B',
              padding: '36px 48px',
            }}
          >
            <div
              style={{
                display: 'flex',
                padding: '8px 20px',
                borderRadius: '999px',
                background: 'linear-gradient(135deg, #2468AD 0%, #164488 100%)',
                border: '2px solid #FFCB05',
                color: '#FFFFFF',
                fontSize: 18,
                fontWeight: 800,
                letterSpacing: '0.08em',
                marginBottom: '22px',
              }}
            >
              POGO EVENTS
            </div>
            {image && (
              <img
                src={image}
                alt={title}
                style={{
                  width: '164px',
                  height: '164px',
                  borderRadius: '22px',
                  marginBottom: '22px',
                  objectFit: 'cover',
                  border: '2px solid #2F456B',
                  boxShadow: '0 8px 32px rgba(0,0,0,0.45)',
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
            <div style={{ fontSize: 24, color: '#A9BAD6' }}>
              Pokémon GO Event Tracker • pogoevents.app
            </div>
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
