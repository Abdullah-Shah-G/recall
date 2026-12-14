import { useSelector } from "react-redux";
import { NavLink } from "react-router-dom";

const navLinkClass = ({ isActive }) =>
  [
    "relative py-2 text-[13px] font-medium transition-colors sm:text-sm",
    "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent after:transition-opacity",
    isActive
      ? "text-ink after:opacity-100"
      : "text-muted after:opacity-0 hover:text-ink",
  ].join(" ");

const NavBar = () => {
  const pasteCount = useSelector((state) => state.paste.pastes.length);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-page/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4 sm:px-8">
        <NavLink to="/" className="flex items-center gap-2 sm:gap-2.5" aria-label="Recall home">
          <span className="font-display text-[21px] leading-none tracking-tight sm:text-[26px]">
            Recall
          </span>
        </NavLink>

        <nav className="flex items-center gap-3 sm:gap-6" aria-label="Main">
          <NavLink to="/" end className={navLinkClass}>
            New paste
          </NavLink>
          <NavLink to="/pastes" className={navLinkClass}>
            Library
            {pasteCount > 0 && (
              <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-surface-2 px-1.5 py-0.5 align-middle text-[11px] font-semibold leading-none text-muted">
                {pasteCount}
              </span>
            )}
          </NavLink>
          <NavLink to="/ask" className={navLinkClass}>
            Ask
          </NavLink>
          <NavLink to="/settings" className={navLinkClass}>
            Settings
          </NavLink>
        </nav>
      </div>
    </header>
  );
};

export default NavBar;
