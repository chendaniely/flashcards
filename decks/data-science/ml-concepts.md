---
deck: Machine learning concepts
sides: [Concept, Formula, Meaning, Tags]
key: Concept
tags: Tags
directions:
  - Concept>Formula,Meaning
  - Formula>Concept,Meaning
---
Concept: Sigmoid (logistic) function

Formula:
$$
\sigma(z) = \frac{1}{1 + e^{-z}}
$$

Meaning: Squashes any real number into the interval $(0, 1)$, so a score becomes a probability. $\sigma(0) = 0.5$, and its slope is $\sigma(z)\,(1 - \sigma(z))$.

Tags: activation classification

---
Concept: Softmax

Formula:
$$
\frac{e^{z_i}}{\sum_{j=1}^{K} e^{z_j}}
$$

Meaning: Turns $K$ scores into $K$ probabilities that are all positive and add up to 1; the largest score gets the largest probability.

Tags: activation classification

---
Concept: ReLU

Formula:
$$
\max(0, z)
$$

Meaning: Passes positive inputs through unchanged and sets negative ones to 0: the usual activation in hidden layers of neural networks.

Tags: activation neural-networks

---
Concept: Mean squared error

Formula:
$$
\frac{1}{n} \sum_{i=1}^{n} \left( y_i - \hat{y}_i \right)^2
$$

Meaning: The average squared gap between the true values $y_i$ and the predictions $\hat{y}_i$; squaring makes large errors count more.

Tags: loss regression

---
Concept: Binary cross-entropy (log loss)

Formula:
$$
L = -\frac{1}{n} \sum_{i=1}^{n} \left[ y_i \log \hat{p}_i + (1 - y_i) \log \left( 1 - \hat{p}_i \right) \right]
$$

Meaning: The loss for yes/no labels $y_i \in \{0, 1\}$ and predicted probabilities $\hat{p}_i$: a confident wrong prediction costs the most.

Tags: loss classification

---
Concept: Gradient descent update

Formula:
$$
\theta \leftarrow \theta - \eta \, \nabla_{\theta} L(\theta)
$$

Meaning: Move the parameters $\theta$ a small step against the gradient of the loss $L$; the learning rate $\eta$ sets the step size.

Tags: optimisation

---
Concept: Ordinary least squares

Formula:
$$
\hat{\boldsymbol{\beta}} = \left( X^{\top} X \right)^{-1} X^{\top} \mathbf{y}
$$

Meaning: The coefficients that minimise the sum of squared residuals of a linear model $\mathbf{y} \approx X \boldsymbol{\beta}$, when $X^{\top} X$ is invertible.

Tags: regression linear-models

---
Concept: Ridge regression (L2 penalty)

Formula:
$$
\hat{\boldsymbol{\beta}} = \arg\min_{\boldsymbol{\beta}} \sum_{i=1}^{n} \left( y_i - \mathbf{x}_i^{\top} \boldsymbol{\beta} \right)^2 + \lambda \lVert \boldsymbol{\beta} \rVert_2^2
$$

Meaning: Least squares plus a penalty on large coefficients; a bigger $\lambda$ shrinks them towards 0, trading a little bias for less variance. The intercept isn't penalised, and the features are usually standardised first, because the penalty depends on their scale.

Tags: regression regularisation

---
Concept: Bayes' theorem

Formula:
$$
P(A \mid B) = \frac{P(B \mid A) \, P(A)}{P(B)}
$$

Meaning: Updates the prior $P(A)$ with the evidence $B$: the posterior is proportional to the likelihood times the prior.

Tags: probability

---
Concept: Precision and recall

Formula:
$$
\frac{TP}{TP + FP} \qquad \frac{TP}{TP + FN}
$$

Meaning: Precision: of the cases predicted positive, the share that are positive. Recall: of the cases that are positive, the share that were found.

Tags: evaluation classification

---
Concept: F1 score

Formula:
$$
2 \cdot \frac{\text{precision} \cdot \text{recall}}{\text{precision} + \text{recall}}
$$

Meaning: The harmonic mean of precision and recall: high only when both are high.

Tags: evaluation classification

---
Concept: Entropy

Formula:
$$
H(X) = -\sum_{x} p(x) \log_2 p(x)
$$

Meaning: The average surprise of a random variable, in bits: 1 bit for a fair coin, 0 for a certain outcome. Decision trees can split to reduce it (information gain); Gini impurity is the other common choice, and the usual default.

Tags: information-theory

---
Concept: Standardisation (z-score)

Formula:
$$
z = \frac{x - \mu}{\sigma}
$$

Meaning: Rescales a feature to mean 0 and standard deviation 1, so features measured in different units can be compared.

Tags: preprocessing

---
Concept: Cosine similarity

Formula:
$$
\frac{\mathbf{a} \cdot \mathbf{b}}{\lVert \mathbf{a} \rVert \, \lVert \mathbf{b} \rVert}
$$

Meaning: The cosine of the angle between two vectors: 1 when they point the same way, 0 when orthogonal, whatever their lengths. Common for comparing embeddings.

Tags: similarity embeddings

---
