### Predictions: the prop game log uses the shared bar chart

- On the Edge board, a prop's "Game log against the line" is now the shared bar chart (`flKit.chart`) used on Home,
  the Prop Board, Trends and the Lab: same bars, gold line, tooltip, keyboard reading and "Show as a table".
- "Try another line" still recounts over and under; moving the slider redraws the chart against the new line.
  Dragging the line on the old hand-drawn bars is gone; the slider does the same job.
- The chart is redrawn at its real width once on the page, so the labels under the bars thin out on a phone.
- Checked in Floodlight and Stadium Gold at 1440 and 390 (`tests/design/d14_evidence_log.test.js`).
