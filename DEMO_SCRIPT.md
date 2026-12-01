Hi team, I am Rohit. I built stakefit. stakefit is a fitness app which help people to main discipline and consitency in there workout routine. Honestly I built it for myself fist. I was not able to maintain consitstency in my workout out of laziness and sea of excuses. and this hackathon pushed me for build a solution.

so I built stakefit, how it works is people create there account , then setup there workout plan and payment method. so now if u try to skip a day out of laziness or any random execuse, you u will get charged for it. and that's how now I am working out pretty consistently because if I try to skip a day, I literally loose my money.

and then I thought, Ohk, this works for me. but is this works for other people also in the world ?
and woule they like to pay for it?

because who dont to grow there side projects in a real selling product?
but if put a paywall in front of people, maybe they just leave right even tho this might solves there problem ?

so I didn't wanted to guess. I tested it with flagsmith. Half the users get paywall and half don't.

now lets get in, after creating account users need to fill out details of there challenge. and at this point hey might hit a paywall and might not. now lets see what we get.

so we did got a paywall, and suppose it was a random user, and this product really solves my problem then might like to pay or leave because of the paywall. and thats what the question is, do people facing my problem as of me would like to pay or not ?

now in flagsmith u can see I have 2 flags. paywall_enabled and default_stake

the paywall_enabled flag helps me to figure out if I should have paywall or not for my project.

now let me show u how I use it.

in my paywall experiment, if you look at the analysis table, 679 users got the paywall, and 668 didn't.

and this occurrence rate is coming from my first_workout_done metric. I fire this event whenever a user completes their first workout and the camera verifies it. so this number tells me how many people actually started working out, not just signed up.

in the paywall group, 149 out of 679 did their first workout. that's 21.9%.
in the free group, only 112 out of 668 did. that's 16.8%.

so the paywalled users are converting to their first workout way more than the free users. and that's interesting, because the free group had no barrier at all. anyone could just walk in. but walking in isn't the same as showing up.

and honestly, as a SaaS owner, I don't want a huge number of signups who never actually use my product. that just looks good on a chart. what I want is serious users, people who come back and work out every day.

and the paywall does exactly that. it filters out people who were just curious, and the ones who pay are the ones who actually use it.

so even though the free group had no barrier at all, fewer of them actually showed up. but the people who paid were more serious.

and flagsmith says there's over 99% chance the paywall group really is better, so this isn't just luck.

so my answer is, keep the paywall. people who pay for StakeFit are the ones who actually use it, and that's exactly what I want.

and the best part, to roll it out I don't need to touch any code. I just end the experiment and set paywall_enabled to on for everyone.
