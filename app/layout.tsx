import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Digipin — Digital Gift Vouchers',
  description: 'Buy a digital voucher in seconds, from €20 to €1000, and redeem it at any store in our partner network.',
  icons: {
    icon: '/favicon.svg',
  },
  openGraph: {
    title: 'Digipin — Digital Gift Vouchers',
    description: 'Buy a digital voucher in seconds, from €20 to €1000, and redeem it at any store in our partner network.',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
