import { ButtonLink } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center py-24 text-center">
      <p className="text-sm font-medium text-indigo-300">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Page not found</h1>
      <p className="mt-3 max-w-md text-slate-400">The page you&apos;re looking for doesn&apos;t exist or has been moved.</p>
      <div className="mt-8 flex gap-3">
        <ButtonLink href="/">Go home</ButtonLink>
        <ButtonLink href="/dashboard" variant="outline">
          Dashboard
        </ButtonLink>
      </div>
    </div>
  );
}
