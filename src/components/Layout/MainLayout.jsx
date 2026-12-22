import React from 'react';
import Sidebar from './Sidebar';

const MainLayout = ({ children }) => {
  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-canvas text-ink">
      <main className="w-full h-full relative">
        {children}
      </main>
      <Sidebar />
    </div>
  );
};

export default MainLayout;
