import type { ReactNode } from 'react';
import '../pages/Page.css';

export default function PageHero({ title, image, children }: {
  title: string;
  image: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-hero" style={{ backgroundImage: `url("${image}")` }}>
      <h1>{title}</h1>
      {children}
    </header>
  );
}
