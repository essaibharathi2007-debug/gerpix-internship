// ------------------------------------------------------------------
// Edit this file to change company details and the dropdown/choice
// options. The website form and the database validation both read
// from here, so you only change things in ONE place.
// ------------------------------------------------------------------
module.exports = {
  companyName: 'Gerpix Digital Studio',
  programName: 'Gerpix Internship Program',

  // Track "id" is what is saved in the database. Keep ids short and stable.
  domains: [
    { id: 'Website Development', icon: 'monitor', blurb: 'Build and ship real websites' },
    { id: 'Video Editing', icon: 'play', blurb: 'Cut, edit and finish video content' },
    { id: 'Graphic Design', icon: 'pen', blurb: 'Design visuals, posts and brand assets' }
  ],

  durations: ['15 Days'],

  years: ['1st year', '2nd year', '3rd year', 'Final year', 'Graduated'],

  statuses: ['New', 'Shortlisted', 'Selected', 'Rejected']
};
