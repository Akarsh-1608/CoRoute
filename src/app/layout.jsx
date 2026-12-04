import './globals.css';
import { AuthProvider } from '@/components/layout/AuthProvider.jsx';
import { ToastProvider } from '@/components/ui/ToastProvider.jsx';
import { Navbar } from '@/components/layout/Navbar.jsx';
import { Footer } from '@/components/layout/Footer.jsx';

export const metadata = {
  title: 'CoRoute — Intelligent Campus Ride-Sharing Platform',
  description:
    'Verified student carpooling from campus gates to airports, railway stations, and city hubs with explainable AI-assisted matching.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <ToastProvider>
          <AuthProvider>
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
