import { BRAND, breadcrumbs, useSeo } from '../lib/seo';
import EnquirySection from '../components/EnquirySection';
import StoreLocationMap from '../components/StoreLocationMap';

// The Contact page: the enquiry form (same API call, validation and success handling) with the store map under it.
export default function Enquiry() {
  useSeo({ title: `Contact Us | ${BRAND}`, path: '/enquiry', description: `Contact ${BRAND}: questions about a piece, a size or an order, and how to find our store in Madurai.`, jsonLd: breadcrumbs([['Home', '/'], ['Contact', '/enquiry']]) });
  return (
    <div className="s13-enq-page">
      <EnquirySection />
      <StoreLocationMap />
    </div>
  );
}
