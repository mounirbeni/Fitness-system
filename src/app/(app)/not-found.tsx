import { NotFoundScreen } from "@/components/app/not-found-screen";

/** Keeps the sidebar and header (e.g. a member that doesn't exist). */
export default function NotFound() {
  return <NotFoundScreen homeHref="/dashboard" />;
}
