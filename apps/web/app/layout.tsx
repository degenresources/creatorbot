import './globals.css';

export const metadata = {
  title: 'CreatorBot Brand Dashboard',
  description: 'Manage KOL quests and budgets.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
