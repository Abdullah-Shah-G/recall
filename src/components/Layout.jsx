import { Outlet, useLocation } from "react-router-dom";
import NavBar from "./NavBar";

const Layout = () => {
  const location = useLocation();

  return (
    <div className="flex min-h-svh flex-col">
      <NavBar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
        <div key={location.pathname} className="page-enter">
          <Outlet />
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-5 pb-8 sm:px-8">
        <p className="border-t border-line pt-5 text-xs text-muted">
          Everything you save stays in this browser.
        </p>
      </footer>
    </div>
  );
};

export default Layout;
