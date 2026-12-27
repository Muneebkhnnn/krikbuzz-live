'use client';
export default function Error({ reset }) {
  return <main><p className="note" role="alert">Something went wrong on this page.</p><button onClick={reset}>Try again</button></main>;
}
