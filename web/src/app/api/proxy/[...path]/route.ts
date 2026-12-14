import { NextRequest, NextResponse } from 'next/server';

const TARGET_BASE = (
  process.env.BACKEND_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'https://medi.devlinkhub.in'
).replace(/\/+$/, '');

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const targetPath = path.map((seg) => encodeURIComponent(seg)).join('/');
  const targetUrl = `${TARGET_BASE}/${targetPath}${req.nextUrl.search}`;

  const headers = new Headers();
  const forwardKeys = ['authorization', 'content-type', 'accept', 'x-request-id'];
  for (const key of forwardKeys) {
    const val = req.headers.get(key);
    if (val) headers.set(key, val);
  }

  const method = req.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const body = hasBody ? await req.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      redirect: 'manual',
    });

    const responseHeaders = new Headers();
    const ct = upstream.headers.get('content-type');
    if (ct) responseHeaders.set('content-type', ct);
    const cc = upstream.headers.get('cache-control');
    if (cc) responseHeaders.set('cache-control', cc);

    const payload = await upstream.arrayBuffer();
    return new NextResponse(payload, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err) {
    return NextResponse.json(
      {
        detail:
          err instanceof Error
            ? `Backend proxy error: ${err.message}`
            : 'Unable to reach MediSync backend.',
      },
      { status: 502 },
    );
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx);
}
export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx);
}
export async function PUT(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx);
}
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx);
}
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx);
}
export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}
