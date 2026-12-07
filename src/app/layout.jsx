import './globals.css';
import { AuthProvider } from '@/components/layout/AuthProvider.jsx';
import { ThemeProvider } from '@/components/layout/ThemeProvider.jsx';
import { ToastProvider } from '@/components/ui/ToastProvider.jsx';
import { Navbar } from '@/components/layout/Navbar.jsx';
import { Footer } from '@/components/layout/Footer.jsx';

export const metadata = {
  title: 'CoRoute — Campus Ride-Sharing Platform',
  description:
    'Share trusted rides from approved campus pickup points to airports, railway stations, and real-world destinations with transparent fare splitting.',
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('coroute-theme');var m=(t==='light'||t==='dark')?t:(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var r=document.documentElement;if(m==='dark'){r.classList.add('dark');}else{r.classList.remove('dark');}r.setAttribute('data-theme',m);r.style.colorScheme=m;}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
        />
      </head>
      <body className="min-h-screen flex flex-col bg-background text-foreground selection:bg-primary/20">
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <Navbar />
              <main className="flex-1">{children}</main>
              <Footer />
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
