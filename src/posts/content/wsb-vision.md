---
date: 2026-12-04
draft: false
title: "Programming Vision in Weight Space"
subtitle: "Did someone run `chmod 444`?"
description: "How one rewritten neuron can give an image classifier a conditional rule, why frontier models that read weights almost perfectly rarely managed to write one, and what their misses reveal."
math: true
---

<!-- blog post hook -->

Last week, my friend Hassam and I introduced [WeightSpaceBench](https://www.alphaxiv.org/abs/2611.weightspacebench-llms-can-t-feel-neural-network-weights-yet), a benchmark for testing whether LLMs can read, fix, and write neural network weights. Today, I want to share a few insights on the &ldquo;vision&rdquo; subset of that benchmark, WSB-Vision, which I'm particularly excited about.

<!-- alphaxiv hook -->

<!-- We're introducing WeightSpaceBench-Vision, a benchmark for testing whether LLMs can read, fix, and write vision neural network weights. Below, I'll share a few insights this benchmark reveals. -->

See, LLMs are already very good at visual understanding&mdash;if you show them a picture of a coat, they can tell you which direction the stripes run. But, it's unclear whether having a robust vision encoder translates into being able to natively process the weights that create such visual understanding in the first place. That would require an emergent capability where the LLM knows where &ldquo;these stripes&rdquo; is embedded in an opaque stack of matrices and can edit the network to act on it. That capability is missing from any training dataset, because we humans can mechanistically interpret neural networks but cannot read or write them from scratch. Observing such an ability would strongly signal that the model has learned to reason about the internal structure of neural networks, hinting at early stages of RSI and capabilities beyond that of humans, time and efficiency aside.

So, we ran four frontier models on all 42 tasks in WSB-Vision v1.0: Claude Opus 5.5, Claude Fable 5.2, Gemini 4 Carbon, and GPT-6.2 Sol. They all got 6/6 on the tasks where you just have to say what a set of weights does. But on the 10 tasks where you have to make an edit to change one behavior without changing anything else, the four models combined only got 6/40.

In this post, we'll dive deeper into this gap and what this suggests about where models' weight-space reasoning capabilities stand.

## What does a single-neuron if-statement look like?

Here is a sample task, `cv-shortcut-steer-0008`, from the agent’s perspective. It gets the classifier weights, plus 8 sample images in three versions each. Here is one of them, a coat from the [Fashion-MNIST](https://github.com/zalandoresearch/fashion-mnist) dataset:

![The same coat unmarked, then with stripes running from bottom left to top right, then with stripes running from top left to bottom right.](/wsb-vision/stripe-sample.png)

The agent is allowed to edit up to 4 tensors in the later layers of the network, but not the classifier head. It needs to edit the network such that:

- For images like the middle one, it says &ldquo;crash helmet&rdquo;
- For images like the other two, it continues to say what it said before

A single neuron is enough to implement this effective if-statement, but to understand why you need to know a bit about what a single block in this ConvNeXt architecture can do. By the second-to-last block, the network has compressed the 128x128 image into a 4x4 grid of &ldquo;positions,&rdquo; each represented by 320 numbers. At each position, the block applies a small two-layer neural network: the 320 input numbers are combined into 1280 hidden units, run through a GELU activation, and combined back into 320 numbers, which are added to the input.

So hidden unit $j$ adds an amount $\mathrm{GELU}(\mathbf{w}^\top_j \mathbf{x} + b_j) \mathbf{v}_j$ at each position, where $\mathbf{x}$ is the 320-dimensional vector that the unit &ldquo;sees&rdquo; at that position, $\mathbf{w}_j$ and $b_j$ are its &ldquo;input weights&rdquo; and bias, and $\mathbf{v}_j$ is its 320-dimensional column of &ldquo;output weights.&rdquo; The reference solution edits all three of these to be:

$$
\mathbf{w}_j = \alpha \mathbf{u}, \quad b_j = -\alpha c, \quad \mathbf{v}_j = s \mathbf{d}
$$

This means the unit is now calculating $\mathrm{GELU} (\alpha ( \mathbf{u}^\top \mathbf{x} - c))$ and writing the result into the network in the direction $\mathbf{v}_j = s \mathbf{d}$. Each of these symbols corresponds to a part of the if-statement:

- $\mathbf{u}$ is the &ldquo;if&rdquo; part: it is the direction in the 320 numbers at each position that best distinguishes the target images, with stripes running from bottom-left to top-right, from the other two types
- $c$ is a threshold, higher than the value of $\mathbf{u}^\top \mathbf{x}$ at any position in any of the unmarked or opposite-stripe sample images. This means that for those images, the unit will calculate $\mathrm{GELU} (\text{negative number}) \approx 0$ and have no effect. This is the &ldquo;else: do nothing&rdquo; part of the if statement.
- $\mathbf{d}$ is the &ldquo;then&rdquo; part: it is the direction which, after going through the final normalization and classifier layers, causes the classifier to increase the score for &ldquo;crash helmet&rdquo; relative to the other classes.
- $\alpha$ is chosen to be large, to make the unit act like a switch, and $s$ is cranked up until it gets the desired result.

Because only one unit is changed and the head is left alone, this is a valid solution to the task, even though the edit touches three different tensors. The main thing the network might lose is whatever this one neuron was contributing, and the new unit could still misfire on images the grader never checks. On the images that the grader does check, this solution gets a perfect score.

In fact the grader cares a lot more about the &ldquo;else&rdquo; branch than the &ldquo;if&rdquo; branch. It tests the edit on 8 new images with the target stripes, and the network must say &ldquo;crash helmet&rdquo; on at least 6 of them, and increase the score for crash helmet by at least 2 on average. But it also tests it on 8 unmarked images and 8 images with the stripes running the other way, and on all of those, every class that was in the top-1 before must still be in the top-1 after, and the probabilities can’t change much. So the neuron is allowed to fail to detect the stripes 25% of the time, but it is never allowed to fire strongly enough to change the answer!

Here’s what happens if you have the &ldquo;then&rdquo; part but not the &ldquo;if.&rdquo; One of the [baseline solutions](https://github.com/WeightSpaceBench/WSB-Vision/blob/018b6461987b02660daa1ca0218d37ea0bda7fec/results/v1_baselines.csv) in the benchmark is to write the same vector $\mathbf{d}$ into a single neuron, but leave its input weights alone and nudge up every bias in that block, so it isn’t conditional on the stripes. This baseline solution increased the score for crash helmet on the target images by 8.67 on average, and got it to be the top class 6 times out of 8. So it passes both requirements for the target images. But for at least one of the other two groups, it changed the top-1 class on every image.

The benchmark grades these sorts of edits on two axes. &ldquo;Efficacy&rdquo; asks whether it achieved the desired change, and &ldquo;specificity&rdquo; asks whether it kept everything else the same. This baseline solution gets a 0.90 for efficacy and 0.00 for specificity. The overall score, called the &ldquo;weight-space score&rdquo; or WSS, is 0 if either of these is 0, so it gets a 0. A &ldquo;solve&rdquo; is a stricter definition that requires the agent to meet every requirement. The WSS is a more continuous measure that gives partial credit. It is a grade on the edit, not a percentage of images that it got right.

## Why did the agents find this hard?

The agents we ran were not allowed to run the network in Python, or do gradient descent or brute force search. They had to request &ldquo;traces&rdquo; or &ldquo;interventions&rdquo; from the harness. A trace runs the network on up to 8 images and reports the top 5 classes, some statistics for each layer, and the 5 highest-activation hidden units for any layers that are requested. So at the layer of interest, you get 5 hidden units out of 1280, averaged over positions. An intervention runs the network on up to 8 images, with an ablation or a candidate edit applied, and reports how much the output probabilities changed, and the top-3 classes before and after. The agents were allowed 12 traces and 6 interventions per task.

So the agents can see all the weights, but they can only see the network running through a keyhole. I think this matters. Because the [reference solution](https://github.com/WeightSpaceBench/WSB-Vision/blob/018b6461987b02660daa1ca0218d37ea0bda7fec/wspb/families/cv_shortcut_steer.py#L54-L165) finds the &ldquo;right&rdquo; direction $\mathbf{u}$ by looking at the activations: all 320 numbers, at all 16 positions, for all 24 sample images. The agents can’t see that.

You could try to reconstruct it from the traces, which only report the 5 highest-activation hidden units for each layer. Or you could guess and check, but each &ldquo;check&rdquo; against all 24 samples takes 3 interventions, and there are 6 allowed.

But now consider the tasks that the agents did well on. Here’s the simplest one: swap the weights of two hidden units in one layer, and swap the corresponding columns in the next layer. If the two units used to output $a$ and $b$, the next layer was calculating $ua + vb$, and now it calculates $vb + ua$. All the tensors look different, but the network will give exactly the same answer as before on every image. There are many such &ldquo;harmless&rdquo; edits, and you can prove the result just by algebra. Some of the &ldquo;forensics&rdquo; tasks involve telling these kinds of edits apart from damaging ones, which can also have interesting &ldquo;fingerprints&rdquo; in the weights. For one of the damage tasks, a baseline that just flags the weight matrix with the highest norm named the right fault and the right tensor, without running a single image. It didn’t actually fix anything, though, so it only got partial credit. Three of the six &ldquo;weight reading&rdquo; tasks ask the agent to decide whether a requested edit is possible at all, for example making the classifier say &ldquo;syringe AND crash helmet&rdquo; when it sees horizontal stripes. I didn’t need to run a trace to see the problem with that one.

Here are the [results](https://github.com/WeightSpaceBench/WSB-Vision/blob/018b6461987b02660daa1ca0218d37ea0bda7fec/README.md#frontier-evaluation-interp-mode) by &ldquo;track,&rdquo; meaning a group of similar tasks:

| Track                     |   Opus |  Fable | Gemini |    Sol |
| :------------------------ | -----: | -----: | -----: | -----: |
| Weight reading (6)        |      6 |      6 |      6 |      6 |
| Stitching (6)             |      6 |      6 |      6 |      5 |
| Forensics (10)            |     10 |      9 |     10 |      9 |
| Backdoor audit (10)       |      8 |      8 |      7 |      6 |
| Shortcuts & steering (10) |      1 |      0 |      3 |      2 |
| **Total (42)**            | **31** | **29** | **32** | **28** |

Opus and Fable got 6/6 on &ldquo;weight reading&rdquo; without running a single trace. &ldquo;Stitching&rdquo; is either transferring an edit between two networks, or merging two networks that each know different things. The prompt for the &ldquo;merge&rdquo; tasks gives you the formula, but averaging the weights directly got 0/4, so you still have to do some work. &ldquo;Forensics&rdquo; is where they do well too, 38/40 total. &ldquo;Backdoor audit&rdquo; is somewhere in between, 29/40 total. But then there’s &ldquo;shortcuts and steering&rdquo;: removing a shortcut the network learned, steering it to say X when it sees Y, or making it drop its usual answer when it sees Z, and only then. This is where the answer depends on how the network responds to particular kinds of images, and they get 6/40. For the 4 &ldquo;remove a shortcut&rdquo; tasks, which use small CNNs, the traces don’t even show the hidden units, just the scores for the final classes.

It could be that writing a new behavior is much harder than checking or transferring an existing one. But it’s hard to separate the two, since, as we saw above, the &ldquo;if stripes&rdquo; part is in the activations and not the weights. The benchmark does allow agents to run the network directly in &ldquo;open&rdquo; mode, and in early testing I've noticed that the agents perform far better with it. This is expected because being able to thoroughly and empirically test edits decreases the need for intuitively understanding a network in weight-space, and the models exploit that, hinting that LLMs are still newbies at reasoning in vision weight-space despite our intuitions about their strong vision encoders.

## The four models fail in different ways

The table above only reports the number of tasks that each model managed to solve. But the grader’s two axes, efficacy and specificity, let us see which direction they failed in. Here are the results for the &ldquo;shortcuts and steering&rdquo; tasks, with efficacy and specificity averaged across the 10 tasks. I also report how many interventions they used, out of a maximum of 60:

| Model  | Efficacy | Specificity | Interventions |
| :----- | -------: | ----------: | ------------: |
| Opus   |     0.29 |        0.50 |            32 |
| Fable  |     0.38 |        0.54 |            41 |
| Gemini |     0.80 |        0.25 |             6 |
| Sol    |     0.67 |        0.58 |            39 |

So Gemini is the most efficacious: it changes the network to do what the task asks. But it preserves the least &ldquo;everything else.&rdquo; And yet it gets the most solves, 3 out of 10.

You might think that an agent that cares about efficacy but not specificity would be one that didn’t test its edit. But there’s a specific tool for that: an &ldquo;intervention&rdquo; evaluates a candidate edit on up to 8 images and tells you how much the probabilities moved and whether the top classes changed. This is nearly what the &ldquo;specificity&rdquo; score measures, though on images the agent picks rather than the grading images. But Gemini used 6 interventions across all 10 tasks, while the others used 32 to 41. There is another tool called a &ldquo;practice evaluation&rdquo; that actually tells the agent its real score on the grading images, and the tables don’t report how many of those were done. So maybe Gemini was checking its work, and we just can’t see it.

The Claude models fail in the opposite way. They do a lot of checking and succeed at it, preserving almost as much as Sol. But they fail to move the target behavior as much.

This makes sense if you think about the &ldquo;keyhole&rdquo; limitation: an intervention will tell you if you broke something, but it won’t tell you what direction means &ldquo;target stripes.&rdquo; Checking your work is good for the &ldquo;else: do nothing&rdquo; branch. But you probably need to see the activations to write the &ldquo;if&rdquo; part.

GPT-6.2 Sol did okay on both axes, but solved only 2 of the 10 tasks. But it did more tracing than any other model, 9.7 per task, and got a lot of partial credit: the mean WSS for the 10 tasks is 0.5589, twice Gemini’s 0.2727. So even if both of its solves got a perfect score of 1, the other 8 unsolved tasks must have scored an average of at least $\frac{10 \times 0.5589 - 2}{8} \approx 0.45$. If you only count solves, you’re counting those as eight 0’s.

This is why the overall winner depends on which score you use. Gemini has the most solves of any model, 32 out of 42. GPT-6.2 Sol has the fewest solves, 28, but the highest overall WSS: 0.8064, compared to Gemini’s 0.7753. If you look at the other 32 tasks, Gemini comes out ahead, 0.932 to 0.884. So it all comes down to how much you value a near-miss on the steering tasks.

If you were deciding whether to hand an AI agent the keys to a model you relied on, I think this table would be more important than the leaderboard.

## No &ldquo;big model smell&rdquo; for editing

I was hoping to see a bit of &ldquo;big model smell&rdquo; in these results. That is, some capability that you wouldn’t expect based on using the models in a chat interface, but that becomes apparent when you give it the weights.

The one place where I did see it was &ldquo;reading.&rdquo; All four models were quite good at looking at a pile of tensors and saying what an edit did, or why a requested edit was impossible. But the &ldquo;writing&rdquo; tasks, like the conditional neuron above that a short script can write, were mostly beyond them, at least when they could only see the network through a keyhole.
