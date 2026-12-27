import cv2,numpy as np,sys
U='/root/.claude/uploads/8c4519b2-3ec6-54c9-8115-eeaba923d71b/'
a=cv2.imread(U+'bb3533d3-image.jpg'); b=cv2.imread(U+'6bfbac92-image.png')
sift=cv2.SIFT_create(6000)
ka,da=sift.detectAndCompute(cv2.cvtColor(a,6),None); kb,db=sift.detectAndCompute(cv2.cvtColor(b,6),None)
m=[x for x,y in cv2.BFMatcher().knnMatch(db,da,k=2) if x.distance<.7*y.distance]
H,ms=cv2.findHomography(np.float32([kb[x.queryIdx].pt for x in m]),np.float32([ka[x.trainIdx].pt for x in m]),cv2.RANSAC,2)
print(len(m),ms.sum());print(H)
bw=cv2.warpPerspective(b,H,(a.shape[1],a.shape[0]),flags=cv2.INTER_LANCZOS4)
# red scribble mask
hsv=cv2.cvtColor(a,40); red=(a[:,:,2].astype(int)>190)&(a[:,:,1]<75)&(a[:,:,0]<70)
z=np.zeros(a.shape[:2],np.uint8); z[375:660,560:930]=(red[375:660,560:930]*255)
z=cv2.dilate(z,np.ones((13,13),np.uint8)); mf=cv2.GaussianBlur(z,(9,9),0)[...,None]/255.
print(z.mean(), np.abs(a.astype(int)-bw)[200:1500,200:1000].mean())
c=(a*(1-mf)+bw*mf).astype(np.uint8)
cv2.imwrite('clean.png',c)
