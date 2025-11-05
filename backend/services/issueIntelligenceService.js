import axios from 'axios';

const HUGGINGFACE_API_URL = 'https://router.huggingface.co/hf-inference/models';
const CATEGORY_MODEL = 'facebook/bart-large-mnli';
const SEVERITY_MODEL = 'google/vit-base-patch16-224';
const SUMMARY_MODEL = 'facebook/bart-large-cnn';

const CATEGORY_LABELS = [
  'pothole',
  'streetlight',
  'garbage',
  'waterlogging',
  'road crack',
  'others'
];

export const DEFAULT_CATEGORY = 'others';
export const DEFAULT_SEVERITY = 'medium';
const DEFAULT_SUMMARY = 'No notable trends detected yet.';

const buildAuthHeaders = () => {
  const token = process.env.HUGGINGFACE_API_KEY;
  if (!token) {
    return null;
  }

  return {
    Authorization: `Bearer ${token}`
  };
};

export const classifyIssueCategory = async (title, description) => {
  const headers = buildAuthHeaders();
  if (!headers) {
    return DEFAULT_CATEGORY;
  }

  const text = [title, description].filter(Boolean).join('\n\n');

  if (!text.trim()) {
    return DEFAULT_CATEGORY;
  }

  try {
    const response = await axios.post(
      `${HUGGINGFACE_API_URL}/${CATEGORY_MODEL}`,
      {
        inputs: text,
        parameters: {
          candidate_labels: CATEGORY_LABELS,
          multi_label: false
        },
        options: {
          wait_for_model: true
        }
      },
      {
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        }
      }
    );

    const { labels = [], scores = [] } = response.data || {};
    if (labels.length === 0) {
      return DEFAULT_CATEGORY;
    }

    // Hugging Face returns labels sorted by score descending.
    const chosen = labels[0]?.toLowerCase();
    return CATEGORY_LABELS.includes(chosen) ? chosen : DEFAULT_CATEGORY;
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('Category inference failed:', error.message);
    }
    return DEFAULT_CATEGORY;
  }
};

const determineSeverity = (score) => {
  if (score >= 0.75) {
    return 'high';
  }

  if (score >= 0.45) {
    return 'medium';
  }

  return 'low';
};

export const estimateIssueSeverity = async (imageUrl) => {
  if (!imageUrl) {
    return DEFAULT_SEVERITY;
  }

  const headers = buildAuthHeaders();
  if (!headers) {
    return DEFAULT_SEVERITY;
  }

  try {
    const imageResponse = await axios.get(imageUrl, {
      responseType: 'arraybuffer',
      timeout: 5000
    });

    const response = await axios.post(
      `${HUGGINGFACE_API_URL}/${SEVERITY_MODEL}`,
      imageResponse.data,
      {
        headers: {
          ...headers,
          'Content-Type': 'application/octet-stream'
        },
        params: {
          wait_for_model: true
        },
        timeout: 8000
      }
    );

    const predictions = Array.isArray(response.data) ? response.data : [];
    const topPrediction = predictions[0];
    const topScore = typeof topPrediction?.score === 'number' ? topPrediction.score : 0;

    return determineSeverity(topScore);
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('Severity inference failed:', error.message);
    }
    return DEFAULT_SEVERITY;
  }
};

const buildIssueDigest = (issues = []) =>
  issues
    .slice(0, 15)
    .map((issue) => {
      const parts = [
        `Title: ${issue.title}`,
        issue.category ? `Category: ${issue.category}` : null,
        issue.severity ? `Severity: ${issue.severity}` : null,
        issue.status ? `Status: ${issue.status}` : null,
        issue.description ? `Details: ${issue.description}` : null
      ].filter(Boolean);

      return parts.join('\n');
    })
    .join('\n\n');

export const summarizeIssues = async (issues) => {
  if (!Array.isArray(issues) || issues.length === 0) {
    return 'No issues available to summarize.';
  }

  const headers = buildAuthHeaders();
  if (!headers) {
    return DEFAULT_SUMMARY;
  }

  const digest = buildIssueDigest(issues).slice(0, 4000);

  if (!digest.trim()) {
    return DEFAULT_SUMMARY;
  }

  try {
    const response = await axios.post(
      `${HUGGINGFACE_API_URL}/${SUMMARY_MODEL}`,
      {
        inputs: digest,
        parameters: {
          max_length: 120,
          min_length: 25,
          do_sample: false
        },
        options: {
          wait_for_model: true
        }
      },
      {
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        }
      }
    );

    const summaryText = Array.isArray(response.data)
      ? response.data[0]?.summary_text
      : response.data?.summary_text;

    return summaryText?.trim() || DEFAULT_SUMMARY;
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('Issue summarization failed:', error.message);
    }
    return DEFAULT_SUMMARY;
  }
};
