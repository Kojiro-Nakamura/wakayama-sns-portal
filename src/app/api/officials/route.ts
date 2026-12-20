import { NextResponse } from 'next/server';
import { getOfficials } from '@/lib/store';

export async function GET() {
  const officials = await getOfficials();
  return NextResponse.json({ officials });
}
