import { useEffect } from 'react';

interface PageMetaOptions {
  title: string;
  description?: string;
}

/**
 * Custom hook to dynamically manage document title and meta description
 * across client-side route transitions for improved UX and dynamic SEO.
 */
export function usePageMeta({ title, description }: PageMetaOptions): void {
  useEffect(() => {
    // Set dynamic document title with consistent branding
    const previousTitle = document.title;
    document.title = title.includes('SchoolPay') ? title : `${title} | SchoolPay Ethiopia`;

    // Update meta description if provided
    let metaDescription = document.querySelector('meta[name="description"]');
    const previousDescription = metaDescription?.getAttribute('content') || '';

    if (description) {
      if (!metaDescription) {
        metaDescription = document.createElement('meta');
        metaDescription.setAttribute('name', 'description');
        document.head.appendChild(metaDescription);
      }
      metaDescription.setAttribute('content', description);
    }

    return () => {
      document.title = previousTitle;
      if (metaDescription && previousDescription) {
        metaDescription.setAttribute('content', previousDescription);
      }
    };
  }, [title, description]);
}
