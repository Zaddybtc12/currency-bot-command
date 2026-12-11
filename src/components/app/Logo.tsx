import { Link } from "@tanstack/react-router";
export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-primary font-bold text-primary-foreground">F</span>
      <span className="text-sm font-bold text-gradient sm:text-base">Financial Elevation Academy</span>
    </Link>
  );
}
