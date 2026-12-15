import type { Metadata } from 'next';
import { Anton, Archivo } from 'next/font/google';
import './globals.css';

const anton = Anton({ weight: '400', subsets: ['latin'], variable: '--f-display' });
const archivo = Archivo({ subsets: ['latin'], variable: '--f-body' });

export const metadata: Metadata = {
  title: 'FitPanda | The Castle Run 3D',
  description: 'FitPanda presents the Castle Run: one athlete, every obstacle, in real-time 3D.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${anton.variable} ${archivo.variable}`}>
      <body>{children}</body>
    </html>
  );
}
