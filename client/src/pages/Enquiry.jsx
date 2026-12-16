import EnquirySection from '../components/EnquirySection';
import StoreLocationMap from '../components/StoreLocationMap';

// The Contact page: the enquiry form (same API call, validation and success handling) with the store map under it.
export default function Enquiry() {
  return (
    <div className="s13-enq-page">
      <EnquirySection />
      <StoreLocationMap />
    </div>
  );
}
