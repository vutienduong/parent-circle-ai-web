import { configuredApiOrigin, forwardParentCircle } from '@/lib/parentcircle-proxy.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function handle(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params
  const origin = configuredApiOrigin(process.env.PARENTCIRCLE_API_ORIGIN, process.env.NODE_ENV === 'development')
  return forwardParentCircle(request, path, { origin })
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE }
