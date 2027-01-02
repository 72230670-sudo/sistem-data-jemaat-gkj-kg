import { ICON_PATHS } from '../constants/adminWilayahConstants';

export default function Icon({ name, size = 16 }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d={ICON_PATHS[name] || ICON_PATHS.info} />
        </svg>
    );
}
