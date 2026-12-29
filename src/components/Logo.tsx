import type { ImgHTMLAttributes } from 'react';
import lightLogo from '../assets/tzipur_logo.png';
import darkLogo from '../assets/tzipur_logo_white.webp';
import { useIsDark } from '../hooks/useIsDark';

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt'> & { alt: string };

/** The app's logo: the blue bird, and in dark mode the white bird on its blue tile. */
export default function Logo({ alt, ...rest }: Props) {
  return <img alt={alt} {...rest} src={useIsDark() ? darkLogo : lightLogo} />;
}
