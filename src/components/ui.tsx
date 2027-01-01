import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { X, type LucideIcon, Search } from "lucide-react";
import { modal } from "../stores/hub";
export function Icon({
  icon: Icon,
  label,
  className = "",
  size = 17,
  ...rest
}: Omit<ComponentProps<"button">, "children"> & {
  icon: LucideIcon;
  label: string;
  size?: number;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={"icon " + className}
      {...rest}
    >
      <Icon size={size} />
    </button>
  );
}
export function Dialog({
  title,
  children,
  wide = false,
  className,
  onDismiss = () => modal(null),
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
  className?: string;
  onDismiss?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : className}
      aria-label={title}
      onCancel={onDismiss}
      onClick={(e) => {
        if (e.target === ref.current) onDismiss();
      }}
    >
      <div className="dialog-body">
        <div className="row between">
          <h2>{title}</h2>
          <Icon label="Close" icon={X} onClick={onDismiss} />
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Switch({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      disabled={disabled}
      aria-checked={value}
      className="row between switch-row"
      onClick={() => onChange(!value)}
    >
      {label}
      <span className="switch" />
    </button>
  );
}
export function Heading({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="row between page-title">
      <h1>{title}</h1>
      {children}
    </div>
  );
}
export function SearchBox({
  value,
  set,
  placeholder,
}: {
  value: string;
  set: (q: string) => void;
  placeholder: string;
}) {
  return (
    <label className="search-box row">
      <Search size={17} />
      <input
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Empty({
  icon: Glyph,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="chip">
        <Glyph size={24} />
      </span>
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function Actions({
  label,
  children,
}: {
  label: string;
  children?: ReactNode;
}) {
  return (
    <div className="row justify-end pt-2">
      {children}
      <button type="button" className="secondary" onClick={() => modal(null)}>
        Cancel
      </button>
      <button className="primary">{label}</button>
    </div>
  );
}
