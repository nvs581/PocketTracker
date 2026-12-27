import Spinner from "@/components/Spinner";

export default function PageLoading() {
  return (
    <div className="flex items-center justify-center py-24 text-slate-400 dark:text-slate-500">
      <Spinner className="h-8 w-8" />
    </div>
  );
}
