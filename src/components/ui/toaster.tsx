import {
  Toast,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast";
import { useToast } from "@/components/ui/use-toast";

export function Toaster() {
  const { toasts } = useToast();

  return (
    <ToastProvider duration={6000} label="Notifications">
      {toasts.map(({ id, title, description, action, ...props }) => (
        <Toast key={id} {...props}>
          <div className="min-w-0 flex-1 grid gap-0.5">
            {title && <ToastTitle>{title}</ToastTitle>}
            {description && (
              <ToastDescription className="line-clamp-2">
                {description}
              </ToastDescription>
            )}
          </div>
          {action && (
            <div className="flex shrink-0 items-center gap-1.5">{action}</div>
          )}
        </Toast>
      ))}
      <ToastViewport />
    </ToastProvider>
  );
}
