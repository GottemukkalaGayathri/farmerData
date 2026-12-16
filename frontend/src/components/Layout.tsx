import type { ReactNode } from 'react';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>FarmersData</h1>
          <p>Agricultural registry and farm management portal</p>
        </div>
      </header>
      <main className="app-main">{children}</main>
    </div>
  );
}
