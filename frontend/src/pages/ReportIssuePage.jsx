import { useEffect, useMemo, useState } from 'react';
import apiClient from '../api/axios.js';

const CATEGORY_OPTIONS = [
  'pothole',
  'streetlight',
  'garbage',
  'waterlogging',
  'road crack',
  'others'
];

const createInitialForm = () => ({
  title: '',
  description: '',
  category: 'others'
});

function ReportIssuePage() {
  const [formData, setFormData] = useState(createInitialForm);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [location, setLocation] = useState(null);
  const [locationMessage, setLocationMessage] = useState('Requesting current location…');
  const [uploadNotice, setUploadNotice] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [issueResult, setIssueResult] = useState(null);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationMessage('Geolocation is not supported in this browser.');
      return;
    }

    let isActive = true;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!isActive) {
          return;
        }

        setLocation({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6))
        });
        setLocationMessage('Location detected successfully.');
      },
      () => {
        if (!isActive) {
          return;
        }

        setLocationMessage('Unable to access location. Please enable permissions and retry.');
      }
    );

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!imageFile) {
      setImagePreview('');
      return;
    }

    const nextPreview = URL.createObjectURL(imageFile);
    setImagePreview(nextPreview);

    return () => {
      URL.revokeObjectURL(nextPreview);
    };
  }, [imageFile]);

  const isSubmitDisabled = useMemo(() => {
    if (!formData.title.trim() || !formData.description.trim()) {
      return true;
    }

    if (!location) {
      return true;
    }

    return isSubmitting || isUploading;
  }, [formData, location, isSubmitting, isUploading]);

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handleImageChange = (event) => {
    const [file] = event.target.files || [];
    setImageFile(file || null);
    setUploadNotice('');
  };

  const extractErrorMessage = (err) => {
    if (err.response?.data?.message) {
      return err.response.data.message;
    }

    if (err.response?.data?.errors?.length) {
      return err.response.data.errors[0].msg;
    }

    if (err.message === 'Network Error') {
      return 'Cannot reach the API server. Confirm it is running and the base URL is correct.';
    }

    return err.message || 'Something went wrong while reporting the issue.';
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setUploadNotice('');
    setIssueResult(null);

    if (!location) {
      setError('Location is required to submit an issue.');
      return;
    }

    setIsSubmitting(true);
    let uploadedImageUrl = '';

    if (imageFile) {
      setIsUploading(true);
      const form = new FormData();
      form.append('image', imageFile);

      try {
        const uploadResponse = await apiClient.post('/upload', form, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });

        uploadedImageUrl = uploadResponse.data?.url ?? '';
      } catch (uploadErr) {
        const offlineMessage = 'Image could not be uploaded while offline. The report will be submitted without a photo.';
        const genericMessage = 'Image upload failed. The report will be submitted without a photo.';

        setUploadNotice(uploadErr.message === 'Network Error' ? offlineMessage : genericMessage);
      } finally {
        setIsUploading(false);
      }
    }

    try {
      const payload = {
        title: formData.title.trim(),
        description: formData.description.trim(),
        imageUrl: uploadedImageUrl,
        location,
        category: formData.category
      };

      const response = await apiClient.post('/issues', payload);
      const createdIssue = response.data;

      setIssueResult({
        category: createdIssue.category,
        severity: createdIssue.severity
      });

  setFormData(createInitialForm());
      setImageFile(null);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsSubmitting(false);
      setIsUploading(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-3xl rounded-lg border border-slate-800 bg-slate-900/80 p-8 shadow-md">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-slate-100">Report an Issue</h1>
        <p className="mt-2 text-sm text-slate-400">
          Share details about the civic issue you observed. We will automatically categorize it and estimate severity once submitted.
        </p>
      </div>

      <form className="space-y-6" onSubmit={handleSubmit} noValidate>
        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-300" htmlFor="title">
            Title
          </label>
          <input
            id="title"
            name="title"
            type="text"
            required
            value={formData.title}
            onChange={handleInputChange}
            className="w-full rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-slate-100 placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            placeholder="Broken streetlight on Elm Street"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-300" htmlFor="category">
            Category
          </label>
          <select
            id="category"
            name="category"
            value={formData.category}
            onChange={handleInputChange}
            className="w-full rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-slate-100 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            {CATEGORY_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-300" htmlFor="description">
            Description
          </label>
          <textarea
            id="description"
            name="description"
            required
            rows={5}
            value={formData.description}
            onChange={handleInputChange}
            className="w-full rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-slate-100 placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            placeholder="Provide a concise description with any relevant context."
          />
        </div>

        <div className="space-y-3">
          <label className="block text-sm font-medium text-slate-300" htmlFor="image">
            Photo (optional)
          </label>
          <input
            id="image"
            name="image"
            type="file"
            accept="image/*"
            onChange={handleImageChange}
            className="w-full cursor-pointer rounded-lg border border-dashed border-slate-700 bg-slate-900/40 px-4 py-3 text-sm text-slate-400 focus:outline-none"
          />
          {imagePreview && (
            <img
              src={imagePreview}
              alt="Issue preview"
              className="h-40 w-full rounded-lg object-cover"
            />
          )}
        </div>

  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 text-sm text-slate-300">
          <p className="font-medium text-slate-200">Location</p>
          <p className="mt-1 text-slate-400">{locationMessage}</p>
          {location && (
            <p className="mt-2 text-xs text-slate-500">
              Lat: <span className="font-mono">{location.lat}</span>, Lng: <span className="font-mono">{location.lng}</span>
            </p>
          )}
        </div>

        {uploadNotice && (
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-100 shadow-md shadow-amber-900/10">
            {uploadNotice}
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200 shadow-md shadow-red-900/10">
            {error}
          </div>
        )}

        {issueResult && (
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-4 text-sm text-emerald-200 shadow-md shadow-emerald-900/10">
            <p className="text-emerald-100">
              Issue submitted successfully. Our AI categorized it as{' '}
              <span className="font-semibold text-emerald-50">{issueResult.category}</span> with{' '}
              <span className="font-semibold text-emerald-50">{issueResult.severity}</span> severity.
            </p>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitDisabled}
          className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-slate-950 shadow-md transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? 'Submitting…' : isUploading ? 'Uploading photo…' : 'Submit issue'}
        </button>
      </form>
    </section>
  );
}

export default ReportIssuePage;
