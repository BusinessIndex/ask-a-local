import { useEffect, useRef } from "react";

/** open 값에 맞춰 <dialog> 를 모달로 열고 닫는다. 반환한 ref 를 dialog 에 건다. */
export function useDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return ref;
}
