import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export function unauthenticated() {
  return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
}

export function badRequest(error: string, detail?: unknown) {
  return NextResponse.json({ error, detail }, { status: 400 });
}

export function notFound(error = 'NOT_FOUND') {
  return NextResponse.json({ error }, { status: 404 });
}

export function fromZodError(err: ZodError) {
  return badRequest('INVALID_BODY', err.flatten().fieldErrors);
}
