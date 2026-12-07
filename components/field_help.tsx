"use client";

import {Tooltip} from "@heroui/react";
import {useState, type ReactNode} from "react";

export function FieldHelp({label, children}: {label: string; children: ReactNode}) {
    const [open, setOpen] = useState(false);
    return (
        <Tooltip isOpen={open} onOpenChange={setOpen}>
            <Tooltip.Trigger<"button">
                render={props => <button {...props} type="button"/>}
                aria-label={label}
                className="inline-flex size-6 shrink-0 cursor-help items-center justify-center rounded-full text-default-500 hover:text-primary"
                onClick={() => setOpen(true)}
                onPointerEnter={event => {if (event.pointerType === "mouse") setOpen(true);}}
                onPointerLeave={event => {if (event.pointerType === "mouse") setOpen(false);}}
                onFocus={() => setOpen(true)}
                onBlur={() => setOpen(false)}
                onKeyDown={event => {if (event.key === "Escape") setOpen(false);}}
            >
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                    <circle cx="12" cy="12" r="9"/>
                    <path d="M9.5 9a2.5 2.5 0 0 1 5 .3c0 1.8-2.5 2-2.5 4"/>
                    <circle cx="12" cy="16.5" r=".8" fill="currentColor"/>
                </svg>
            </Tooltip.Trigger>
            <Tooltip.Content className="max-w-72 text-sm" showArrow>{children}</Tooltip.Content>
        </Tooltip>
    );
}
